/** POST /v1/chat (IA-01): respuesta en Server-Sent Events con los eventos de ChatStreamEvent. */
import Anthropic from "@anthropic-ai/sdk";
import { endpoints, type ChatStreamEvent } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { clientIpOf } from "../../lib/client-ip.ts";
import { storeInfo } from "../tradein/service.ts";
import { ChatLimits, costUsd, dbSpendStore, loadChatConfig, type ChatConfig, type SpendStore } from "./limits.ts";
import { runChat, whatsappUrl, type ChatClient } from "./service.ts";
import { dbChatData, type ChatData } from "./tools.ts";

export type ChatRouteOptions = { client?: ChatClient; data?: ChatData; chatConfig?: ChatConfig; spendStore?: SpendStore };

const UNAVAILABLE = {
  off: "El asistente no está disponible en este momento. Escríbenos por WhatsApp y te ayudamos.",
  budget: "El asistente ya atendió muchas preguntas hoy. Escríbenos por WhatsApp y te respondemos.",
  quota: "Llegaste al límite de preguntas por hoy en el chat. Sigamos por WhatsApp.",
  error: "Tuve un problema para responder. Inténtalo de nuevo o escríbenos por WhatsApp.",
} as const;

export const chatRoutes: FastifyPluginAsyncZod<ChatRouteOptions> = async (app, opts) => {
  const cfg = opts.chatConfig ?? loadChatConfig();
  const client: ChatClient | null = opts.client ?? (cfg.enabled ? new Anthropic({ maxRetries: 1, timeout: 30_000 }) : null);
  const data = opts.data ?? dbChatData(app.db);
  const limits = new ChatLimits(cfg, opts.spendStore ?? dbSpendStore(app.db));
  if (!client) app.log.warn("Chat apagado: falta ANTHROPIC_API_KEY (o CHAT_ENABLED=false). Responde con WhatsApp.");

  app.post(
    endpoints.chat.path,
    {
      schema: { tags: ["tienda"], summary: "Asistente de la tienda (SSE)", body: endpoints.chat.body },
      config: { rateLimit: { max: cfg.perIpPerMinute, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      const store = storeInfo(app.config);
      const ip = clientIpOf(req, app.config.clientIpSecret);
      const { sessionId, messages, context } = req.body;

      reply.hijack();
      reply.raw.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
        connection: "keep-alive",
      });
      const send = (e: ChatStreamEvent) => {
        if (!reply.raw.writableEnded) reply.raw.write(`data: ${JSON.stringify(e)}\n\n`);
      };
      const toWhatsApp = (key: keyof typeof UNAVAILABLE) => {
        send({ type: "text", delta: UNAVAILABLE[key] });
        send({ type: "handoff", reason: key, whatsappUrl: whatsappUrl(store, `¡Hola! Vengo de la tienda en línea. ${messages.at(-1)!.content.slice(0, 300)}`) });
      };

      const abort = new AbortController();
      reply.raw.on("close", () => abort.abort());
      try {
        if (client) await limits.load();
        const blocked = client ? limits.take(sessionId, ip) : "off";
        if (blocked) {
          toWhatsApp(blocked as keyof typeof UNAVAILABLE);
          req.log.info({ chat: { blocked } }, "chat sin modelo");
          return;
        }
        const r = await runChat({ client: client!, model: cfg.model, data, store, messages, page: context?.page, send, signal: abort.signal });
        const usd = costUsd(cfg.model, r.inputTokens, r.outputTokens);
        // La respuesta ya salió: si la base falla, se registra y el gasto queda solo en memoria.
        await limits.spend(usd).catch((err) => req.log.error({ err }, "chat: no se guardó el gasto"));
        // Registro para medir uso y costo (analytics): sin el texto de la conversación.
        req.log.info({ chat: { in: r.inputTokens, out: r.outputTokens, usd: Number(usd.toFixed(5)), handoff: r.handoff } }, "chat respondido");
        if (r.unbackedPrices.length) req.log.warn({ chat: { unbackedPrices: r.unbackedPrices } }, "chat: precio sin respaldo de la base");
      } catch (err) {
        if (!abort.signal.aborted) {
          req.log.error({ err }, "chat falló");
          toWhatsApp("error");
        }
      } finally {
        send({ type: "done" });
        reply.raw.end();
      }
    },
  );
};

/** Conversación del asistente (IA-01/03/04): bucle de herramientas con streaming, control de precios y paso a humano. */
import Anthropic from "@anthropic-ai/sdk";
import type { ChatMessage, ChatStreamEvent, ProductSummary, StoreInfo } from "@tienda-celu/contracts";
import { systemPrompt } from "./prompt.ts";
import { newTurnFacts, runTool, TOOLS, type ChatData, type TurnFacts } from "./tools.ts";

/** Solo lo que se usa del SDK, para poder probar sin red. */
export type ChatClient = { messages: Pick<Anthropic["messages"], "stream"> };

export type ChatOptions = {
  client: ChatClient;
  model: string;
  data: ChatData;
  store: StoreInfo;
  messages: ChatMessage[];
  /** Página donde está el cliente (ej. /p/iphone-13-128gb). */
  page?: string;
  send: (event: ChatStreamEvent) => void;
  signal?: AbortSignal;
};

export type ChatResult = { inputTokens: number; outputTokens: number; unbackedPrices: number[]; handoff: boolean };

/** Rondas de herramientas por respuesta: buscar → ver detalle → responder sobra. */
const MAX_TOOL_ROUNDS = 4;
/** Historial que se le manda al modelo: lo reciente basta y abarata cada turno. */
const HISTORY = 12;
const MAX_TOKENS = 1024;

export const PRICE_WARNING = "\n\n_Confirma el precio en la página del producto antes de comprar._";

export function whatsappUrl(store: StoreInfo, text: string): string {
  return `https://wa.me/${store.whatsappNumber}?text=${encodeURIComponent(text)}`;
}

/** Montos en pesos que aparecen en el texto ("$ 1.650.000", "$95.000", "1.650.000 pesos"). */
export function amountsIn(text: string): number[] {
  const re = /\$\s?(\d{1,3}(?:\.\d{3})+|\d{4,})|(\d{1,3}(?:\.\d{3})+)\s*(?:pesos|cop)\b/gi;
  return [...text.matchAll(re)].map((m) => Number((m[1] ?? m[2])!.replace(/\./g, "")));
}

/**
 * Montos que no salen de las herramientas de este turno ni de los datos de la tienda. Vale la suma o
 * resta de dos montos conocidos (precio + domicilio, precio − retoma); cualquier otro es inventado.
 */
export function unbackedPrices(text: string, allowed: Set<number>): number[] {
  const known = [...allowed];
  const ok = (n: number) => allowed.has(n) || known.some((a) => allowed.has(n - a) || allowed.has(a - n));
  return amountsIn(text).filter((n) => !ok(n));
}

/** Montos que dice el cliente ("500 mil", "1,5 millones", "$ 800.000"): repetirlos no es inventar un precio. */
export function amountsSaid(text: string): number[] {
  const words = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(mil(?:lones?|l[oó]n)?|palos?)\b/gi)].map((m) => {
    const n = Number(m[1]!.replace(",", "."));
    return Math.round(/^mil$/i.test(m[2]!) ? n * 1_000 : n * 1_000_000);
  });
  const plain = [...text.matchAll(/\b\d{1,3}(?:\.\d{3})+\b/g)].map((m) => Number(m[0].replace(/\./g, "")));
  return [...amountsIn(text), ...words, ...plain];
}

/** Productos enlazados en la respuesta ([nombre](/p/slug)) que salieron de las herramientas, para las tarjetas. */
export function linkedProducts(text: string, facts: TurnFacts): ProductSummary[] {
  const slugs = [...new Set([...text.matchAll(/\]\(\/p\/([\w-]+)\)/g)].map((m) => m[1]!))];
  return slugs.flatMap((s) => facts.products.get(s) ?? []).slice(0, 6);
}

/** El último mensaje es del cliente; el historial arranca en uno del cliente (lo exige la API). */
function history(messages: ChatMessage[]): Anthropic.MessageParam[] {
  const recent = messages.slice(-HISTORY);
  while (recent.length && recent[0]!.role !== "user") recent.shift();
  return recent.map((m) => ({ role: m.role, content: m.content }));
}

export async function runChat(o: ChatOptions): Promise<ChatResult> {
  const facts = newTurnFacts();
  for (const z of o.store.shippingZones ?? []) facts.prices.add(z.priceCop);
  facts.prices.add(o.store.shipping.freeFromCop);
  for (const n of amountsSaid(o.messages.at(-1)!.content)) facts.prices.add(n);

  const messages = history(o.messages);
  if (o.page && /^\/[\w\-/]*$/.test(o.page)) {
    messages.push({ role: "system", content: `El cliente está viendo la página ${o.page} de la tienda.` } as unknown as Anthropic.MessageParam);
  }
  const result: ChatResult = { inputTokens: 0, outputTokens: 0, unbackedPrices: [], handoff: false };
  let text = "";

  for (let round = 0; ; round++) {
    // Se enreda buscando: mejor una persona que seguir gastando.
    if (round === MAX_TOOL_ROUNDS) {
      facts.handoff ??= { motivo: "Pregunta que el asistente no pudo resolver", resumen: "" };
      break;
    }
    const stream = o.client.messages.stream(
      {
        model: o.model,
        max_tokens: MAX_TOKENS,
        system: systemPrompt(o.store),
        tools: TOOLS,
        output_config: { effort: "low" },
        messages,
      },
      { signal: o.signal },
    );
    let firstDelta = true;
    stream.on("text", (delta) => {
      // Texto de una ronda nueva (después de una herramienta): párrafo aparte, no pegado al anterior.
      if (firstDelta && text && !/\s$/.test(text)) {
        text += "\n\n";
        o.send({ type: "text", delta: "\n\n" });
      }
      firstDelta = false;
      text += delta;
      o.send({ type: "text", delta });
    });
    const message = await stream.finalMessage();
    result.inputTokens += message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0);
    result.outputTokens += message.usage.output_tokens;

    if (message.stop_reason === "refusal") {
      facts.handoff ??= { motivo: "El asistente no pudo responder esa pregunta", resumen: "" };
      break;
    }
    const toolUses = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    // max_tokens puede cortar una herramienta a medias: no se corre.
    if (message.stop_reason !== "tool_use" || toolUses.length === 0) break;

    messages.push({ role: "assistant", content: message.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const t of toolUses) {
      const out = await runTool(o.data, facts, t.name, t.input).catch(() => ({
        content: "La consulta falló. Di que no pudiste revisarlo ahora y ofrece WhatsApp.",
        isError: true,
      }));
      results.push({ type: "tool_result", tool_use_id: t.id, content: out.content, ...(out.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: results });
  }

  result.unbackedPrices = unbackedPrices(text, facts.prices);
  if (result.unbackedPrices.length) o.send({ type: "text", delta: PRICE_WARNING });
  const cards = linkedProducts(text, facts);
  if (cards.length) o.send({ type: "products", products: cards });
  if (facts.handoff) {
    result.handoff = true;
    const lastQuestion = o.messages.at(-1)!.content.slice(0, 300);
    o.send({
      type: "handoff",
      reason: facts.handoff.motivo,
      whatsappUrl: whatsappUrl(o.store, `¡Hola! Vengo del chat de la tienda en línea. ${facts.handoff.resumen || lastQuestion}`),
    });
  }
  return result;
}

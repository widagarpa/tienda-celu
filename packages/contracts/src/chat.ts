import { z } from "zod";
import { Id } from "./primitives.ts";
import { ProductSummary } from "./catalog.ts";

export const ChatRole = z.enum(["user", "assistant"]);

export const ChatMessage = z.object({
  role: ChatRole,
  content: z.string().min(1).max(2000),
});

/** POST /v1/chat — la respuesta llega como Server-Sent Events (ver ChatStreamEvent). */
export const ChatRequest = z.object({
  /** Id anónimo generado por el navegador para agrupar la conversación. */
  sessionId: z.string().min(8).max(64),
  /** Historial reciente; el último mensaje debe ser del usuario. */
  messages: z
    .array(ChatMessage)
    .min(1)
    .max(20)
    .refine((m) => m.at(-1)?.role === "user", "El último mensaje debe ser del usuario"),
  /** Dónde está el cliente, para respuestas con contexto. */
  context: z
    .object({
      phoneModelId: Id.optional(),
      productId: Id.optional(),
      page: z.string().max(200).optional(),
    })
    .optional(),
});

/** Cada evento SSE (`data: <json>`) del stream de /v1/chat. */
export const ChatStreamEvent = z.discriminatedUnion("type", [
  /** Fragmento de texto de la respuesta. */
  z.object({ type: z.literal("text"), delta: z.string() }),
  /** Productos recomendados para mostrar como tarjetas. */
  z.object({ type: z.literal("products"), products: z.array(ProductSummary).max(6) }),
  /** El bot sugiere hablar con una persona. */
  z.object({ type: z.literal("handoff"), whatsappUrl: z.url(), reason: z.string() }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

// Tipos (mismo nombre que el esquema)
export type ChatRole = z.output<typeof ChatRole>;
export type ChatMessage = z.output<typeof ChatMessage>;
export type ChatRequest = z.input<typeof ChatRequest>;
export type ChatStreamEvent = z.output<typeof ChatStreamEvent>;

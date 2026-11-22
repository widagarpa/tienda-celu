"use server";

import {
  TradeInCreateRequest,
  TradeInDecisionRequest,
  TradeInQuoteRequest,
  type TradeInCreateResponse,
  type TradeInQuote,
  type TradeInRequestView,
} from "@tienda-celu/contracts";
import { createTradeIn, decideTradeIn, quoteTradeIn } from "@/lib/api";
import type { Result } from "@/lib/api/types";

const invalid = (message = "Revisa los datos marcados.") =>
  ({ ok: false, error: { code: "VALIDATION_ERROR", message } }) as const;

const failed = {
  ok: false,
  error: { code: "INTERNAL_ERROR", message: "Algo falló. Inténtalo de nuevo o escríbenos por WhatsApp." },
} as const;

/** Calculadora de retoma (WEB-20). */
export async function quoteTradeInAction(input: unknown): Promise<Result<TradeInQuote>> {
  const p = TradeInQuoteRequest.safeParse(input);
  if (!p.success) return invalid();
  try {
    return await quoteTradeIn(p.data);
  } catch {
    return failed;
  }
}

/** Formulario de retoma: crea la solicitud RT-XXXXXX. */
export async function createTradeInAction(input: unknown): Promise<Result<TradeInCreateResponse>> {
  const p = TradeInCreateRequest.safeParse(input);
  if (!p.success) return invalid();
  try {
    return await createTradeIn(p.data);
  } catch {
    return failed;
  }
}

/** El cliente acepta o rechaza la oferta final. */
export async function decideTradeInAction(code: string, input: unknown): Promise<Result<TradeInRequestView>> {
  const p = TradeInDecisionRequest.safeParse(input);
  if (!p.success) return invalid("Escribe el mismo WhatsApp con el que hiciste la solicitud.");
  try {
    return await decideTradeIn(code, p.data);
  } catch {
    return failed;
  }
}

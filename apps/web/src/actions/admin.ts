"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import {
  AdminLoginRequest,
  AdminLoginResponse,
  AdminOrder,
  AdminProduct,
  AdminProductCreate,
  AdminProductUpdate,
  AdminTradeInRequest,
  AdminTradeInUpdate,
  AdminVariantCreate,
  AdminVariantUpdate,
  ApiError,
  ChangeOwnPassword,
  InventoryMovement,
  OkResponse,
  StaffAccount,
  StaffCreate,
  StaffUpdate,
  StockAdjustment,
  StockAdjustmentResponse,
  TradeInPriceRow,
  TradeInPriceUpdate,
  TradeInSettings,
  UpdateOrderStatusRequest,
  adminEndpoints as e,
  buildPath,
  tradeInEndpoints as t,
} from "@tienda-celu/contracts";
import { ADMIN_AVAILABLE, ADMIN_COOKIE, adminRawCall, adminSend, getAdminToken } from "@/lib/admin/api";
import type { Result } from "@/lib/api/types";

/**
 * Acciones del panel (WEB-13). Cada una valida con el contrato antes de llamar a la API,
 * y devuelve los errores esperados como resultado para mostrarlos en español.
 */

type Fail = Extract<Result<never>, { ok: false }>;
const invalid = (err: z.ZodError): Fail => ({
  ok: false,
  error: { code: "VALIDATION_ERROR", message: err.issues[0]?.message ?? "Revisa los datos.", details: err.issues },
});

async function send<S extends z.ZodType, R extends z.ZodType>(
  input: unknown,
  inSchema: S,
  outSchema: R,
  path: string,
  method: "POST" | "PATCH" | "PUT",
  tags: string[] = [],
): Promise<Result<z.output<R>>> {
  const p = inSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const r = await adminSend(outSchema, path, method, p.data);
  if (r.ok) for (const tag of tags) updateTag(tag); // la tienda ve el cambio de inmediato
  return r;
}

// ---------------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------------

export async function loginAction(input: unknown): Promise<Result<{ name: string }>> {
  if (!ADMIN_AVAILABLE) {
    return { ok: false, error: { code: "INTERNAL_ERROR", message: "El panel necesita la API real (NEXT_PUBLIC_USE_MOCKS=false)." } };
  }
  const p = AdminLoginRequest.safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await adminRawCall(e.login.path, { method: "POST", body: p.data, token: null });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = ApiError.safeParse(json);
    return { ok: false, error: err.success ? err.data.error : { code: "INTERNAL_ERROR", message: "No pudimos iniciar sesión." } };
  }
  const data = AdminLoginResponse.parse(json);
  (await cookies()).set(ADMIN_COOKIE, data.token, {
    httpOnly: true, // JavaScript del navegador no puede leerla
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(data.expiresAt),
  });
  return { ok: true, data: { name: data.user.name } };
}

export async function logoutAction(): Promise<void> {
  const token = await getAdminToken();
  if (token) await adminRawCall(e.logout.path, { method: "POST", token }).catch(() => null);
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/login");
}

export async function changePasswordAction(input: unknown) {
  return send(input, ChangeOwnPassword, OkResponse, e.changePassword.path, "POST");
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

export async function updateOrderStatusAction(code: string, input: unknown) {
  return send(input, UpdateOrderStatusRequest, AdminOrder, buildPath(e.updateOrderStatus.path, { code }), "PATCH");
}

// ---------------------------------------------------------------------------
// Productos, variantes e inventario
// ---------------------------------------------------------------------------

export async function createProductAction(input: unknown) {
  return send(input, AdminProductCreate, AdminProduct, e.createProduct.path, "POST", ["catalogo"]);
}

export async function updateProductAction(id: string, input: unknown) {
  return send(input, AdminProductUpdate, AdminProduct, buildPath(e.updateProduct.path, { id }), "PATCH", ["catalogo"]);
}

export async function createVariantAction(productId: string, input: unknown) {
  return send(input, AdminVariantCreate, AdminProduct, buildPath(e.createVariant.path, { id: productId }), "POST", ["catalogo"]);
}

export async function updateVariantAction(variantId: string, input: unknown) {
  return send(input, AdminVariantUpdate, AdminProduct, buildPath(e.updateVariant.path, { id: variantId }), "PATCH", ["catalogo"]);
}

/** Últimos movimientos de una variante (ventas, cancelaciones, ajustes). */
export async function listMovementsAction(variantId: string): Promise<Result<z.output<typeof InventoryMovement>[]>> {
  const res = await adminRawCall(buildPath(e.listMovements.path, { id: variantId }));
  if (!res.ok) return { ok: false, error: { code: "INTERNAL_ERROR", message: "No pudimos cargar los movimientos." } };
  const p = z.object({ items: z.array(InventoryMovement) }).safeParse(await res.json().catch(() => null));
  return p.success ? { ok: true, data: p.data.items } : { ok: false, error: { code: "INTERNAL_ERROR", message: "Respuesta inesperada de la API." } };
}

export async function adjustStockAction(variantId: string, input: unknown) {
  return send(input, StockAdjustment, StockAdjustmentResponse, buildPath(e.adjustStock.path, { id: variantId }), "POST", ["catalogo"]);
}

// ---------------------------------------------------------------------------
// Retomas
// ---------------------------------------------------------------------------

export async function updateTradeInAction(code: string, input: unknown) {
  return send(input, AdminTradeInUpdate, AdminTradeInRequest, buildPath(t.adminUpdate.path, { code }), "PATCH");
}

export async function setTradeInSettingsAction(input: unknown) {
  return send(input, TradeInSettings, TradeInSettings, t.adminSetSettings.path, "PUT", ["retoma"]);
}

export async function setTradeInPricesAction(phoneModelId: string, input: unknown) {
  return send(input, TradeInPriceUpdate, TradeInPriceRow, buildPath(t.adminSetPrices.path, { phoneModelId }), "PUT", ["retoma"]);
}

// ---------------------------------------------------------------------------
// Equipo
// ---------------------------------------------------------------------------

export async function createStaffAction(input: unknown) {
  return send(input, StaffCreate, StaffAccount, e.createStaff.path, "POST");
}

export async function updateStaffAction(id: string, input: unknown) {
  return send(input, StaffUpdate, StaffAccount, buildPath(e.updateStaff.path, { id }), "PATCH");
}

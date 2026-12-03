"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import {
  AdminCoupon,
  AdminCouponCreate,
  AdminCouponUpdate,
  AdminSubcategory,
  AdminSubcategoryCreate,
  AdminSubcategoryListResponse,
  AdminSubcategoryOrder,
  AdminSubcategoryUpdate,
  AdminLoginRequest,
  AdminLoginResponse,
  AdminOrder,
  AdminPhoneModelCreate,
  AdminPhoneModelUpdate,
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
  PRODUCT_IMAGE_MAX_BYTES,
  PhoneModel,
  ProductImageMime,
  StaffAccount,
  StaffCreate,
  StaffUpdate,
  StockAdjustment,
  StockAdjustmentResponse,
  TradeInPriceRow,
  TradeInPriceUpdate,
  TradeInSettings,
  UpdateOrderStatusRequest,
  UploadStatus,
  UploadedImage,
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
  // Con el prefijo __Host- el navegador solo acepta el borrado si también va con Secure y Path=/.
  (await cookies()).delete({ name: ADMIN_COOKIE, path: "/", secure: process.env.NODE_ENV === "production" });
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

/**
 * (API-08) Sube una foto de producto: la API la valida, la sube firmada a Cloudinary y devuelve el
 * link, que el formulario agrega a las fotos del producto. El navegador ya la achicó.
 */
export async function uploadProductImageAction(form: FormData): Promise<Result<UploadedImage>> {
  const fail = (message: string): Fail => ({ ok: false, error: { code: "VALIDATION_ERROR", message } });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Elige una foto.");
  if (!ProductImageMime.safeParse(file.type).success) return fail("La foto debe ser JPG, PNG o WEBP.");
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) return fail("La foto pesa más de 10 MB.");

  const out = new FormData();
  out.set("file", file, file.name || "foto.jpg");
  const res = await adminRawCall(e.uploadProductImage.path, { method: "POST", form: out });
  if (res.status === 401) redirect("/admin/login?vencida=1");
  const json: unknown = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: UploadedImage.parse(json) };
  const err = ApiError.safeParse(json);
  if (!err.success) return { ok: false, error: { code: "INTERNAL_ERROR", message: "No se pudo subir la foto. Inténtalo de nuevo." } };
  const reason = (err.data.error.details as { reason?: string } | undefined)?.reason;
  if (reason === "fotos_sin_configurar") {
    return { ok: false, error: { ...err.data.error, message: "Falta conectar Cloudinary en la API. Mientras tanto, pega links de fotos." } };
  }
  return { ok: false, error: err.data.error };
}

/** (API-08) "Probar conexión": prueba las llaves de Cloudinary sin subir nada. */
export async function checkUploadsAction(): Promise<Result<UploadStatus>> {
  const res = await adminRawCall(e.uploadStatus.path, { query: { check: "true" } });
  if (res.status === 401) redirect("/admin/login?vencida=1");
  const json: unknown = await res.json().catch(() => null);
  const ok = UploadStatus.safeParse(json);
  if (res.ok && ok.success) return { ok: true, data: ok.data };
  const err = ApiError.safeParse(json);
  return { ok: false, error: err.success ? err.data.error : { code: "INTERNAL_ERROR", message: "No se pudo consultar la API." } };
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
// Modelos de celular (solo admin): "¿Cuál es tu celular?", compatibilidad y retoma
// ---------------------------------------------------------------------------

export async function createPhoneModelAction(input: unknown) {
  return send(input, AdminPhoneModelCreate, PhoneModel, e.createPhoneModel.path, "POST", ["catalogo", "retoma"]);
}

export async function updatePhoneModelAction(id: string, input: unknown) {
  return send(input, AdminPhoneModelUpdate, PhoneModel, buildPath(e.updatePhoneModel.path, { id }), "PATCH", ["catalogo", "retoma"]);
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

// ---------------------------------------------------------------------------
// (0.17.0) Subcategorías: la tienda las ve de inmediato (etiqueta "catalogo")
// ---------------------------------------------------------------------------

export async function createSubcategoryAction(input: unknown) {
  return send(input, AdminSubcategoryCreate, AdminSubcategory, e.createSubcategory.path, "POST", ["catalogo"]);
}

export async function updateSubcategoryAction(id: string, input: unknown) {
  return send(input, AdminSubcategoryUpdate, AdminSubcategory, buildPath(e.updateSubcategory.path, { id }), "PATCH", ["catalogo"]);
}

export async function reorderSubcategoriesAction(input: unknown) {
  return send(input, AdminSubcategoryOrder, AdminSubcategoryListResponse, e.reorderSubcategories.path, "PUT", ["catalogo"]);
}

export async function deleteSubcategoryAction(id: string) {
  const r = await adminSend(OkResponse, buildPath(e.deleteSubcategory.path, { id }), "DELETE");
  if (r.ok) updateTag("catalogo");
  return r;
}

// ---------------------------------------------------------------------------
// (0.16.0) Cupones
// ---------------------------------------------------------------------------

export async function createCouponAction(input: unknown) {
  return send(input, AdminCouponCreate, AdminCoupon, e.createCoupon.path, "POST");
}

export async function updateCouponAction(id: string, input: unknown) {
  return send(input, AdminCouponUpdate, AdminCoupon, buildPath(e.updateCoupon.path, { id }), "PATCH");
}

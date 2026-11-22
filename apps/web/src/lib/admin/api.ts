import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError, StaffUser, adminEndpoints, type StaffRole } from "@tienda-celu/contracts";
import type { z } from "zod";
import type { Result } from "@/lib/api/types";
import { forwardedClientIp } from "@/lib/client-ip";

/**
 * Cliente del panel (/v1/admin/*). Solo en el servidor: el token vive en una cookie httpOnly
 * que el navegador no puede leer con JavaScript.
 *
 * El panel necesita la API real (el modo mock no tiene administración).
 */
export const ADMIN_COOKIE = "tc_admin";
export const ADMIN_AVAILABLE = process.env.NEXT_PUBLIC_USE_MOCKS === "false";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function getAdminToken(): Promise<string | null> {
  return (await cookies()).get(ADMIN_COOKIE)?.value ?? null;
}

type Init = { method?: string; body?: unknown; query?: Record<string, unknown>; token?: string | null };

async function call(path: string, init: Init = {}) {
  const url = new URL(path, API_URL);
  for (const [k, v] of Object.entries(init.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const token = init.token === undefined ? await getAdminToken() : init.token;
  return fetch(url, {
    method: init.method ?? "GET",
    headers: {
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      // IP real del empleado: el bloqueo por intentos y el límite de login son por persona.
      ...(await forwardedClientIp()),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
}

/** Sesión vencida o sin permiso de sesión → volver al login. */
function onUnauthorized(): never {
  redirect("/admin/login?vencida=1");
}

/** Para las páginas: devuelve los datos o lanza (lo atrapa el error.tsx del panel). */
export async function adminGet<T extends z.ZodType>(schema: T, path: string, query?: Record<string, unknown>): Promise<z.output<T>> {
  const res = await call(path, { query });
  if (res.status === 401) onUnauthorized();
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = ApiError.safeParse(json);
    throw new Error(e.success ? e.data.error.message : `La API respondió ${res.status}`);
  }
  return schema.parse(json);
}

/** Igual que adminGet, pero null si no existe (404) → la página muestra notFound(). */
export async function adminGetOrNull<T extends z.ZodType>(schema: T, path: string): Promise<z.output<T> | null> {
  const res = await call(path);
  if (res.status === 401) onUnauthorized();
  if (res.status === 404) return null;
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = ApiError.safeParse(json);
    throw new Error(e.success ? e.data.error.message : `La API respondió ${res.status}`);
  }
  return schema.parse(json);
}

/** Para las acciones: errores esperados (validación, permisos, conflicto) como resultado. */
export async function adminSend<T extends z.ZodType>(
  schema: T,
  path: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body?: unknown,
): Promise<Result<z.output<T>>> {
  const res = await call(path, { method, body });
  if (res.status === 401) onUnauthorized();
  const json: unknown = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: schema.parse(json) };
  const e = ApiError.safeParse(json);
  return {
    ok: false,
    error: e.success ? e.data.error : { code: "INTERNAL_ERROR", message: "Algo falló. Inténtalo de nuevo." },
  };
}

/** Usuario con sesión. null si no hay sesión válida. */
async function getCurrentStaff(): Promise<z.output<typeof StaffUser> | null> {
  if (!ADMIN_AVAILABLE) return null;
  const token = await getAdminToken();
  if (!token) return null;
  const res = await call(adminEndpoints.me.path, { token });
  if (!res.ok) return null;
  const p = StaffUser.safeParse(await res.json().catch(() => null));
  return p.success ? p.data : null;
}

/**
 * Para el marco del panel (Gate + chip del usuario comparten una consulta). Las páginas usan
 * requireStaff, con su propia consulta: compartir la promesa con el layout hace que Next la vea
 * fuera del Suspense de la página y bloquee la navegación instantánea.
 */
const getLayoutStaff = cache(getCurrentStaff);

export async function requireLayoutStaff() {
  const user = await getLayoutStaff();
  if (!user) redirect("/admin/login");
  return user;
}

/** Exige sesión (y opcionalmente rol admin). */
export async function requireStaff(role?: StaffRole) {
  const user = await getCurrentStaff();
  if (!user) redirect("/admin/login");
  if (role === "admin" && user.role !== "admin") redirect("/admin");
  return user;
}

export { call as adminRawCall };

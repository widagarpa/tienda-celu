import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient, StaffRole } from "@prisma/client";
import type { AdminLoginResponse, StaffUser } from "@tienda-celu/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Config } from "../../config.ts";
import { AppError } from "../../errors.ts";
import { DUMMY_HASH, verifyPassword } from "./password.ts";

declare module "fastify" {
  interface FastifyRequest {
    staff?: StaffUser & { sessionId: string };
  }
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const INVALID = "Correo o contraseña incorrectos.";

/**
 * Login del panel (API-07).
 * Bloqueo: 5 intentos fallidos dentro de 15 minutos bloquean la cuenta 15 minutos.
 * El mensaje de error es el mismo exista o no el correo (no revela qué cuentas existen).
 */
/** Lanza 403 si la cuenta está bloqueada por intentos fallidos. */
export function assertNotLocked(user: { lockedUntil: Date | null }, now = new Date()): void {
  if (user.lockedUntil && user.lockedUntil > now) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
    throw new AppError(
      "FORBIDDEN",
      `Cuenta bloqueada por demasiados intentos fallidos. Inténtalo de nuevo en ${minutes} minuto${minutes === 1 ? "" : "s"}.`,
      { lockedUntil: user.lockedUntil.toISOString() },
    );
  }
}

/**
 * Suma un intento fallido (login o cambio de clave) de forma ATÓMICA: un solo UPDATE con
 * la ventana de 15 min, así muchos intentos en paralelo no cuentan de menos.
 * Al llegar al máximo bloquea la cuenta `lockMinutes` y reinicia el contador.
 */
export async function registerFailedAttempt(
  db: PrismaClient,
  config: Config,
  userId: string,
): Promise<{ locked: boolean; remainingAttempts: number }> {
  const { maxFailedLogins, lockMinutes } = config.admin;
  const now = new Date();
  const windowStart = new Date(now.getTime() - lockMinutes * 60_000);
  const rows = await db.$queryRaw<{ failedLoginCount: number }[]>`
    UPDATE "StaffUser" SET
      "failedLoginCount" = CASE WHEN "firstFailedAt" IS NULL OR "firstFailedAt" < ${windowStart}
                                THEN 1 ELSE "failedLoginCount" + 1 END,
      "firstFailedAt"    = CASE WHEN "firstFailedAt" IS NULL OR "firstFailedAt" < ${windowStart}
                                THEN ${now} ELSE "firstFailedAt" END,
      "updatedAt" = now()
    WHERE "id" = ${userId}
    RETURNING "failedLoginCount"`;
  const failed = rows[0]?.failedLoginCount ?? maxFailedLogins;
  if (failed < maxFailedLogins) return { locked: false, remainingAttempts: maxFailedLogins - failed };
  await db.staffUser.update({
    where: { id: userId },
    data: { failedLoginCount: 0, firstFailedAt: null, lockedUntil: new Date(now.getTime() + lockMinutes * 60_000) },
  });
  return { locked: true, remainingAttempts: 0 };
}

export async function login(
  db: PrismaClient,
  config: Config,
  input: { email: string; password: string },
  ip?: string,
): Promise<AdminLoginResponse> {
  const { maxFailedLogins, lockMinutes, sessionHours } = config.admin;
  const now = new Date();
  const user = await db.staffUser.findUnique({ where: { email: input.email } });

  if (!user || !user.isActive) {
    await verifyPassword(input.password, DUMMY_HASH);
    throw new AppError("UNAUTHORIZED", INVALID);
  }
  assertNotLocked(user, now);

  if (!(await verifyPassword(input.password, user.passwordHash))) {
    const { locked, remainingAttempts } = await registerFailedAttempt(db, config, user.id);
    if (locked) {
      throw new AppError(
        "FORBIDDEN",
        `Cuenta bloqueada ${lockMinutes} minutos por ${maxFailedLogins} intentos fallidos.`,
      );
    }
    throw new AppError("UNAUTHORIZED", INVALID, { remainingAttempts });
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + sessionHours * 3_600_000);
  await db.$transaction([
    db.staffUser.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, firstFailedAt: null, lockedUntil: null, lastLoginAt: now },
    }),
    db.staffSession.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt, ip } }),
    // Limpieza de sesiones vencidas de este usuario.
    db.staffSession.deleteMany({ where: { userId: user.id, expiresAt: { lt: now } } }),
  ]);
  return {
    token,
    expiresAt: expiresAt.toISOString(),
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}

export async function logout(db: PrismaClient, sessionId: string): Promise<void> {
  await db.staffSession.deleteMany({ where: { id: sessionId } });
}

/** Guarda (preValidation): exige `Authorization: Bearer <token>` válido y, si se indica, un rol. */
export function requireStaff(db: PrismaClient, role?: StaffRole) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) throw new AppError("UNAUTHORIZED", "Inicia sesión para continuar.");
    const session = await db.staffSession.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      throw new AppError("UNAUTHORIZED", "Tu sesión expiró. Inicia sesión de nuevo.");
    }
    const { user } = session;
    if (role === "admin" && user.role !== "admin") {
      throw new AppError("FORBIDDEN", "Solo un administrador puede hacer este cambio.");
    }
    req.staff = { id: user.id, email: user.email, name: user.name, role: user.role, sessionId: session.id };
  };
}

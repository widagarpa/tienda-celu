/** Empleados del panel (0.4.0): el admin crea, edita, desactiva y restablece claves. */
import { Prisma, type PrismaClient, type StaffUser } from "@prisma/client";
import type {
  StaffAccount,
  ChangeOwnPassword as ChangeOwnPasswordSchema,
  StaffCreate as StaffCreateSchema,
  StaffUpdate as StaffUpdateSchema,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import type { Config } from "../../config.ts";
import { AppError, badRequest, conflict, notFound } from "../../errors.ts";
import { assertNotLocked, clearLoginFailures, registerFailedAttempt } from "./auth.ts";
import { hashPassword, verifyPassword } from "./password.ts";

type CreateInput = z.output<typeof StaffCreateSchema>;
type UpdateInput = z.output<typeof StaffUpdateSchema>;
type ChangePasswordInput = z.output<typeof ChangeOwnPasswordSchema>;

function toAccount(u: StaffUser): StaffAccount {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    isActive: u.isActive,
    lockedUntil: u.lockedUntil && u.lockedUntil > new Date() ? u.lockedUntil.toISOString() : undefined,
    lastLoginAt: u.lastLoginAt?.toISOString(),
    createdAt: u.createdAt.toISOString(),
  };
}

export async function listStaff(db: PrismaClient): Promise<StaffAccount[]> {
  const rows = await db.staffUser.findMany({ orderBy: [{ isActive: "desc" }, { role: "asc" }, { name: "asc" }] });
  return rows.map(toAccount);
}

export async function createStaff(db: PrismaClient, input: CreateInput): Promise<StaffAccount> {
  try {
    const row = await db.staffUser.create({
      data: { email: input.email, name: input.name, role: input.role, passwordHash: await hashPassword(input.password) },
    });
    return toAccount(row);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw conflict("Ya existe un usuario con ese correo.", { field: "email" });
    }
    throw e;
  }
}

/**
 * Edita un empleado. Desactivar o restablecer la clave cierra sus sesiones.
 * Siempre debe quedar al menos un admin activo (si no, nadie podría administrar la tienda).
 */
export async function updateStaff(db: PrismaClient, id: string, input: UpdateInput): Promise<StaffAccount> {
  const passwordHash = input.password ? await hashPassword(input.password) : undefined;
  const row = await db.$transaction(async (tx) => {
    // Bloquea a los admins activos para que dos cambios simultáneos no dejen la tienda sin admin.
    const admins = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "StaffUser" WHERE "role" = 'admin' AND "isActive" = true FOR UPDATE`;
    const current = await tx.staffUser.findUnique({ where: { id } });
    if (!current) throw notFound("No existe ese usuario.");

    const losesAdmin =
      current.role === "admin" && current.isActive && (input.role === "staff" || input.isActive === false);
    if (losesAdmin && admins.filter((a) => a.id !== id).length === 0) {
      throw conflict("Debe quedar al menos un administrador activo. Crea o activa otro admin primero.");
    }

    const updated = await tx.staffUser.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(passwordHash ? { passwordHash } : {}),
        ...(input.unlock || passwordHash ? { failedLoginCount: 0, firstFailedAt: null, lockedUntil: null } : {}),
      },
    });
    if (input.isActive === false || passwordHash) await tx.staffSession.deleteMany({ where: { userId: id } });
    if (input.unlock || passwordHash) clearLoginFailures(id);
    return updated;
  });
  return toAccount(row);
}

/**
 * El usuario cambia su propia clave; se cierran sus otras sesiones (la actual sigue abierta).
 * Una clave actual equivocada cuenta como intento fallido, igual que en el login: con una sesión
 * robada o abierta en un computador compartido no se pueden adivinar claves sin límite. Al
 * bloquearse la cuenta se cierran TODAS sus sesiones, también la actual.
 */
export async function changeOwnPassword(
  db: PrismaClient,
  config: Config,
  userId: string,
  sessionId: string,
  input: ChangePasswordInput,
): Promise<void> {
  const user = await db.staffUser.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("UNAUTHORIZED", "Inicia sesión de nuevo.");
  assertNotLocked(user);
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    const { locked, remainingAttempts } = await registerFailedAttempt(db, config, userId);
    if (locked) {
      await db.staffSession.deleteMany({ where: { userId } });
      throw new AppError(
        "FORBIDDEN",
        `Cuenta bloqueada ${config.admin.lockMinutes} minutos por ${config.admin.maxFailedLogins} intentos fallidos. Se cerró tu sesión.`,
      );
    }
    throw badRequest("La clave actual no es correcta.", { field: "currentPassword", remainingAttempts });
  }
  if (input.currentPassword === input.newPassword) {
    throw badRequest("La clave nueva debe ser distinta de la actual.", { field: "newPassword" });
  }
  await db.$transaction([
    db.staffUser.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(input.newPassword),
        failedLoginCount: 0,
        firstFailedAt: null,
      },
    }),
    db.staffSession.deleteMany({ where: { userId, id: { not: sessionId } } }),
  ]);
}

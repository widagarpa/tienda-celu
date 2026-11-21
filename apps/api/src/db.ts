import { PrismaClient } from "@prisma/client";

export type Db = PrismaClient;

export function createDb(): PrismaClient {
  return new PrismaClient({
    log: process.env.PRISMA_LOG === "1" ? ["query", "warn", "error"] : ["warn", "error"],
  });
}

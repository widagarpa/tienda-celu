/**
 * Ejecuta un comando con las variables de `../../.env` (raíz del monorepo) cargadas.
 * Si no hay .env usa los valores de desarrollo del docker-compose.
 *   node scripts/with-env.ts prisma migrate deploy
 */
import { spawnSync } from "node:child_process";
import { loadEnv } from "./env.ts";

loadEnv();
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("Uso: node scripts/with-env.ts <comando> [args...]");
  process.exit(1);
}
// En Windows los binarios de node_modules/.bin son .cmd: hace falta shell.
const result = spawnSync(cmd === "node" ? process.execPath : cmd, args, {
  stdio: "inherit",
  shell: cmd !== "node",
  env: process.env,
});
process.exit(result.status ?? 1);

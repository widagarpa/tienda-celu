import { loadEnv } from "../scripts/env.ts";

loadEnv();
const { buildApp } = await import("./app.ts");
const app = await buildApp();

const close = async (signal: string) => {
  app.log.info(`${signal}: cerrando la API…`);
  await app.close();
  process.exit(0);
};
process.on("SIGINT", () => void close("SIGINT"));
process.on("SIGTERM", () => void close("SIGTERM"));

try {
  await app.listen({ port: app.config.port, host: app.config.host });
  app.log.info(`Documentación OpenAPI en http://localhost:${app.config.port}/docs`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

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

// Pedidos sin pagar vencidos (Wompi, transferencia y contraentrega): cada 5 minutos se cancelan y
// liberan su stock (API-11, API-14).
const { expireUnpaidOrders } = await import("./modules/payments/service.ts");
setInterval(() => {
  expireUnpaidOrders(app.db, app.config)
    .then((codes) => codes.length && app.log.info({ codes }, "Pedidos sin pago cancelados"))
    .catch((err) => app.log.error(err, "No se pudieron vencer los pedidos sin pago"));
}, 5 * 60_000).unref();

try {
  await app.listen({ port: app.config.port, host: app.config.host });
  app.log.info(`Documentación OpenAPI en http://localhost:${app.config.port}/docs`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

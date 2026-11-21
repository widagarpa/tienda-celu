# apps/api — API (Back)

Dueño: **Chat BACK** (rama `feat/back`). Los módulos `src/modules/{chat,whatsapp,analytics}`
son del **Chat IA & WhatsApp & RevOps** (rama `feat/ia-whatsapp`).

Fastify + Prisma + PostgreSQL (`npm run db:up` levanta Postgres en el puerto 5433).
Se crea en la feature `API-01` del roadmap. Valida todas las entradas y salidas con
`@tienda-cel/contracts` y respeta las rutas definidas en `packages/contracts/src/endpoints.ts`.

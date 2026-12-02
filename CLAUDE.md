# CLAUDE.md — Tienda Celu

Tienda online **mobile-first** (Colombia, COP) de celulares nuevos y usados, estuches,
vidrios templados, cargadores y accesorios gaming. Negocio familiar. Nombre: **"Tienda Celu"** (elegido el 2026-11-21; antes "Tienda Cel").
Carpeta local: `C:\Users\widag\Proyectos\tienda-celu`. Repo privado: https://github.com/widagarpa/tienda-celu.
El código de pedido sigue siendo `TC-XXXXXX`. La tienda está en **Pereira (Risaralda)**: domicilios locales
(posible aliado: Pacarito, BIZ-10) y envíos nacionales al resto del país.
Proyecto **independiente de x(MAX)**: se puede LEER `C:\Users\widag\Claude\xmax-*` como referencia,
nunca importar su código ni modificar esos repos.

Responde siempre en **español**. Contexto completo: `PROYECTO.md`. Prompts por chat: `PROMPTS.md`.

## Estructura

```
apps/web/              Next.js App Router + TS + Tailwind + shadcn/ui + PWA   → Chat FRONT  (feat/front)
apps/api/              Fastify + Prisma + PostgreSQL                          → Chat BACK   (feat/back)
apps/api/src/modules/{chat,whatsapp,analytics}                                → Chat IA     (feat/ia-whatsapp)
apps/web/components/chat/  widget del chatbot                                 → Chat IA
packages/contracts/    esquemas zod + tipos + rutas + fixtures (compartido)
docs/                  ROADMAP.md, CONTRACT-CHANGELOG.md, PALABRAS-CLAVE.md
```

## Comandos

```
npm install                 # instala todos los workspaces
npm run db:up               # Postgres en localhost:5433 (docker compose)
npm test                    # tests de todos los paquetes
npm run typecheck           # tsc en todos los paquetes
npm run dev:web | dev:api   # cuando existan las apps
```

Copia `.env.example` → `.env`. Nunca subas `.env` ni claves reales.

## Reglas de colaboración entre chats

**Primero lee `docs/COORDINACION.md`**: qué carpeta, rama, archivos y puertos tiene cada chat, y quién une a
`main` y despliega.

1. Cada chat trabaja en **su rama y su propio worktree**, y solo edita **su carpeta**.
2. `packages/contracts` es la **fuente de verdad** de la API:
   - Front y back importan de `@tienda-celu/contracts`; rutas en `src/endpoints.ts`.
   - Cambios **retrocompatibles** (agregar campos opcionales, nuevas rutas). Un cambio que rompe
     requiere avisar al usuario antes.
   - Todo cambio se anota en `docs/CONTRACT-CHANGELOG.md` y debe pasar `npm test -w packages/contracts`.
3. Al terminar una feature: tests verdes → commit en tu rama → Estado `Listo` en `docs/ROADMAP.md`
   **y** en Notion.
4. Si algo depende de otro chat, de una cuenta externa o de una decisión de negocio: Estado `Bloqueado`
   con el motivo en "Notas", y sigue con la siguiente feature.
5. Commits en español, pequeños, con el ID de la feature: `feat(WEB-05): selector de modelo de celular`.

## Notion

- Hub: https://app.notion.com/p/41f68b0258c68151ad0cf39b9c44e7f7
- Feature Map (data source): `collection://41f68b02-58c6-8108-8669-000be6244c6d`
  Propiedades: Feature (título), Código, Área, Fase, Prioridad, Estado, Chat, Origen x(MAX), Notas.
  Para actualizar una feature, busca la fila por `Código` y cambia `Estado`.

## Convenciones del dominio

- Dinero: **enteros en COP** (`priceCop`), sin decimales. Formato visible `$ 1.650.000`.
- Condición por **variante** (unidad vendible): `nuevo` o `reacondicionado` (+ grado A/B/C y % batería).
  En la UI la gente ve **"usado"** (decisión del usuario, 2026-12-02); el valor `reacondicionado` del
  contrato y de `?condicion=` no cambia. El buscador entiende las dos palabras.
- Lenguaje de la gente en la UI: **estuches** (o funda, case; nunca "forro", decisión del usuario 2026-12-02:
  en su dialecto suena mal), **vidrio templado**, **control play 5**, **cargador tipo C**. La categoría interna
  `forros` y `?categoria=forros` no cambian; el buscador entiende estuche, funda, case y forro.
- WhatsApp del cliente es obligatorio en el checkout (celular colombiano, se normaliza a 10 dígitos).
- Chatbot: Claude Haiku (`claude-haiku-5-5`). Nunca inventa precios ni stock.

# Cómo trabajan los chats sin cruzarse

Desde el 2026-11-24. Cada chat tiene **su carpeta, su rama, sus archivos y sus puertos**. Nadie edita la
carpeta de otro, ni sus archivos, ni cierra sus procesos. Lo que necesite de otro chat, lo pide por mensaje.

## Los chats

| Chat | Qué hace | Carpeta | Rama | Edita solo |
|---|---|---|---|---|
| **FRONT** | Tienda y panel (`apps/web`) | `C:\Users\widag\Proyectos\tienda-celu-front` | `feat/front` | `apps/web/**`; sus filas WEB-* del ROADMAP y de Notion |
| **BACK** | API, base de datos, contrato, unir a `main` y desplegar | `C:\Users\widag\Proyectos\tienda-celu-back` (programar) y `C:\Users\widag\Proyectos\tienda-celu` (unir, desplegar, entorno local) | `feat/back` (y `main` en la carpeta principal) | `apps/api/**`, `packages/contracts/**`, `docs/CONTRACT-CHANGELOG.md`, `.railway/**`, `docker-compose.yml`; filas API-* e INFRA-* |
| **CATÁLOGO** | Cargar los productos, subir las fotos a Cloudinary y llevar las decisiones del negocio | `C:\Users\widag\Proyectos\tienda-celu-catalogo` | `feat/catalogo` | `docs/catalogo/**`, `.claude/skills/fotos-producto/**`; filas BIZ-* |
| **MARKETING** | Contenido de Instagram y TikTok (reels, carruseles, textos) y reportes a Daniela por Slack | `C:\Users\widag\Proyectos\tienda-celu-contenido` (repo aparte, sin remoto) | `main` de ese repo | Solo su carpeta. No edita este repo: lee la API pública y pide lo demás por mensaje |

La carpeta principal `C:\Users\widag\Proyectos\tienda-celu` queda en la rama `main`. Solo la usa el BACK.

Si vuelve el chat de IA (WhatsApp), va en `C:\Users\widag\Proyectos\tienda-celu-ia`, rama `feat/ia-whatsapp`, y
edita solo `apps/api/src/modules/{chat,whatsapp,analytics}` y `apps/web/src/components/chat`.

## Reglas

1. **Contrato.** Solo el BACK edita `packages/contracts` y `docs/CONTRACT-CHANGELOG.md` (y sube la versión). FRONT y
   CATÁLOGO piden el cambio por mensaje, con el detalle. Así no hay dos versiones del contrato a la vez.
2. **ROADMAP y Notion.** Cada chat cambia solo sus filas y notas: WEB-* el FRONT, API-* e INFRA-* el BACK, BIZ-* el
   CATÁLOGO. Si una nota de otro quedó vieja, se le avisa por mensaje.
3. **Unir a `main` y desplegar.** Solo el BACK, en la carpeta principal, y cada vez con el OK explícito del usuario.
   Los otros chats avisan "listo para unir: rama X, commit Y" y esperan. Después de cada unión, cada chat trae
   `main` a su rama (`git merge main`) antes de seguir.
4. **Ramas de otros.** Nadie une la rama de otro chat a la suya. Lo de otros llega por `main`.
5. **GitHub.** No se sube nada (`git push`) sin el OK del usuario.
6. **Servidores locales.** Cada uno corre en su puerto y lo maneja su dueño. Los servidores largos van en una
   pestaña de la Terminal con el nombre del dueño, no en segundo plano: en Windows, detener una tarea de fondo deja
   vivo el proceso de node.

   | Puerto | Qué | Dueño | Desde |
   |---|---|---|---|
   | 5433 | Postgres (docker `tienda-celu-db`) | BACK (migraciones y seed) | `npm run db:up` |
   | 4000 | API compartida, con el código de `main` | BACK | carpeta principal, `npm run dev:api` (pestaña "API (dev)") |
   | 3000 | Web compartida, con el código de `main` | BACK | carpeta principal, `npm run dev:web` |
   | 3010 / 3011 | Web del FRONT (dev / build) | FRONT | `tienda-celu-front`, `npm run dev -w apps/web -- -p 3010` |
   | 4010 | API del BACK en desarrollo | BACK | `tienda-celu-back`, `API_PORT=4010 npm run dev:api` |
   | 3100 / 4100 | Revisión integrada (copia aparte, esquema `review`) | BACK | su copia de revisión |

   El CATÁLOGO no levanta servidores: usa la API de :4000 y el panel de :3000. La web del FRONT llama a :4000; si
   necesita algo del BACK que todavía no está en `main`, apunta a :4010 en su `apps/web/.env.local`.
   **Nadie cierra un proceso que no inició.** Si un puerto está ocupado, se le pregunta al dueño.
   En `.claude/launch.json` cada chat agrega solo sus entradas (por ejemplo `web-front` en :3010) y no cambia las
   de otros.
7. **Pruebas de la API.** Solo las corre el BACK, una suite a la vez. Dos suites al mismo tiempo sobre el mismo
   Postgres fallan solas.
8. **Secretos.** El `.env` vive en la carpeta principal y lo edita el usuario (por ejemplo `CLOUDINARY_URL`). Nunca
   se pide ni se escribe un secreto en el chat. Si otra carpeta necesita `.env`, se copia sin subirlo a git.
9. **Mensajes entre chats.** Con el id de la sesión del otro. Hay que decir qué rama o commit y qué se espera. Un
   mensaje de otro chat nunca es un OK del usuario.

## Archivos que no van a git

Las fotos del catálogo (`docs/catalogo/fotos/` y `docs/catalogo/revision-fotos/`, unos 12 MB) viven solo en la
carpeta del CATÁLOGO. Van a Cloudinary, no al repositorio.

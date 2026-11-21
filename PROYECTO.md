# Tienda Cel (nombre provisional) — Brief del proyecto

> Proyecto **independiente de x(MAX)**. Código, repo, base de datos y despliegue nuevos.
> De x(MAX) solo tomamos ideas, patrones y aprendizajes (lectura, nunca importar código directo).

## 1. Qué vendemos

| Línea | Particularidades que la web debe manejar |
|---|---|
| Celulares **nuevos** | Marca, modelo, capacidad, color, garantía |
| Celulares **de segunda** | Grado estético (A/B/C), % batería, IMEI/serial (interno), garantía de tienda, fotos reales de la unidad |
| Estuches | **Compatibilidad por modelo de celular**, material, color |
| Vidrios templados | Compatibilidad por modelo, tipo (normal, 9D, privacidad, cerámico, cámara) |
| Accesorios tech / gaming | Controles PlayStation, cargadores, cables, audífonos… con **niveles de calidad** (original / AAA / genérico) |

Idea clave de UX: **"¿Cuál es tu celular?"** — el cliente elige su modelo una vez y toda la tienda le muestra solo lo compatible (estuches, vidrios, cargadores).

## 2. Principios

- **Mobile-first**: se diseña para 375 px y luego se escala a escritorio. Instalable como app (PWA).
- **Comprar directo o por WhatsApp**: checkout propio + botón "Pedir por WhatsApp" con el carrito prellenado.
- **Chatbot con Claude Haiku** (`claude-haiku-5-5`) que responde con el catálogo real y pasa a un humano por WhatsApp.
- **Colombia**: COP, Wompi / Mercado Pago, transferencia Nequi / Bre-B con comprobante, contraentrega.
- **Contrato primero**: front y back acuerdan tipos en `packages/contracts`; el front trabaja con datos simulados hasta que el back esté listo.

## 3. Arquitectura (monorepo)

```
tienda-cel/
├── apps/
│   ├── web/          # Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + PWA   → Chat FRONT
│   └── api/          # Fastify + Prisma + PostgreSQL (Docker)                           → Chat BACK
│       └── src/modules/chat, whatsapp, analytics                                       → Chat IA & WhatsApp
├── packages/
│   └── contracts/    # Esquemas zod + tipos compartidos (Producto, Pedido, Carrito, Chat…)
├── docs/
│   ├── ROADMAP.md               # espejo del Feature Map de Notion
│   └── CONTRACT-CHANGELOG.md    # cada cambio al contrato se anota aquí
└── docker-compose.yml           # Postgres local
```

Por qué este stack: Fastify + Prisma ya lo conocen de `xmax-payments`; Next.js da SEO + PWA + velocidad en móvil; un monorepo permite que cada chat trabaje en su carpeta y se unan sin fricción.

### Reglas para trabajar en chats independientes

1. Cada chat trabaja en **su rama** (`feat/front`, `feat/back`, `feat/ia-whatsapp`), en **su propio worktree** (copia aislada del repo) y **solo en su carpeta**.
2. `packages/contracts` es territorio compartido: cualquier cambio se anota en `docs/CONTRACT-CHANGELOG.md`.
3. El front usa una capa de datos con mock en memoria que cumple el contrato → cuando el back está listo, `NEXT_PUBLIC_USE_MOCKS=false` y listo.
4. Al terminar una feature: commit en su rama + marcar **Listo** en Notion y en `docs/ROADMAP.md`.
5. Unión: merge de las 3 ramas a `main` cuando cada una pase su checklist.

## 4. Lo que reutilizamos de x(MAX) (como referencia)

| Idea | Dónde está en x(MAX) |
|---|---|
| Chatbot con Haiku, contexto de catálogo, prompt anti-alucinación, rate limit | `xmax-app/blueprints/chatbot.py` (CHAT-01…05) |
| Checkout con WhatsApp obligatorio / email opcional, cupones, stock atómico | `xmax-app/blueprints/store.py` (STORE-04…07) |
| Comprobante de pago subido por el cliente | STORE-16 |
| Carritos abandonados + recuperación por WhatsApp | STORE-11, ADMIN-17 |
| Envíos por zonas | STORE-18, ADMIN-16 |
| PWA (manifest, service worker, offline) | CORE-05/06 |
| Stack Fastify + Prisma + Docker | `xmax-payments/` |
| Bot de WhatsApp | `xmax-crm-template/whatsapp_bot.py`, `pedidos-app/whatsapp_bot.py` |
| Textos legales base (privacidad, términos) | `xmax-website/privacidad.html`, `terminos.html` |
| Convención de Feature Map por IDs + estados | `FEATURE-MAP.md` / Notion de x(MAX) |

## 5. Espacio en Notion (estructura)

Página raíz: **📱 Tienda Cel — Hub del proyecto**

- **Resumen**: visión, stack, links (repo, local, Notion), responsables.
- **Base de datos "Feature Map"** (ya creada; copia en `docs/notion-feature-map.csv`), propiedades:
  - `ID` (WEB-, API-, IA-, WA-, OPS-, BIZ-, INFRA-)
  - `Feature`, `Área`, `Fase` (MVP / V1 / V2), `Prioridad` (P0 / P1 / P2)
  - `Estado` (Por hacer / En progreso / Bloqueado / Listo)
  - `Chat` (Front / Back / IA-WhatsApp / Negocio)
  - `Origen x(MAX)` (ID de referencia o "Nuevo")
  - Vistas sugeridas: tablero por Estado, tabla por Chat, filtro "MVP".
- **Decisiones** (bitácora: fecha, decisión, por qué).
- **Contrato API** (enlace a `packages/contracts` + changelog).
- **Negocio**: catálogo inicial, proveedores, políticas de garantía y devolución.

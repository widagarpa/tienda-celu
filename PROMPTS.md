# Prompts y loops por chat — Tienda Celu

Orden recomendado:
1. ✅ **Paso 0 hecho** (21 nov 2026): monorepo, `packages/contracts`, `docs/ROADMAP.md`, docker-compose.
2. Se abren el **Chat BACK** y el **Chat IA & WhatsApp & RevOps**, cada uno en **su propio worktree**
   (copia aislada del repo en su rama). Así nunca se pisan cambiando de rama en la misma carpeta.
3. Cada chat puede correr su `/loop` para avanzar solo por el roadmap.

> Repo: `C:\Users\widag\Proyectos\tienda-celu` (acceso directo "Tienda Celu" en el Escritorio).
> Las reglas completas para cualquier chat están en `CLAUDE.md` (se cargan solas).

---

## Bloque común (va al inicio de los 3 prompts)

```
CONTEXTO DEL PROYECTO
- Tienda online mobile-first (Colombia, COP) de: celulares nuevos y de segunda, estuches, vidrios
  templados, accesorios tecnológicos y gaming (controles PlayStation, etc.) en diferentes calidades
  (original / AAA / genérico). Es el negocio de mi esposa.
- Es un proyecto NUEVO e independiente de x(MAX). Puedes LEER x(MAX) en C:\Users\widag\Claude\xmax-*
  para tomar ideas y patrones, pero nunca importar su código ni tocar esos repos.
- Repo: C:\Users\widag\Proyectos\tienda-celu (monorepo con npm workspaces; lee CLAUDE.md)
    apps/web          → Next.js App Router + TS + Tailwind + shadcn/ui + PWA (Chat FRONT)
    apps/api          → Fastify + Prisma + PostgreSQL en Docker (Chat BACK)
    apps/api/src/modules/{chat,whatsapp,analytics} → Chat IA & WhatsApp & RevOps
    packages/contracts → esquemas zod compartidos (fuente de verdad del contrato)
    docs/ROADMAP.md, docs/CONTRACT-CHANGELOG.md, PROYECTO.md
- Reglas de colaboración:
  1. Trabaja SOLO en tu carpeta y en tu rama. No edites carpetas de otros chats.
  2. Si necesitas cambiar packages/contracts: hazlo de forma retrocompatible y anótalo en
     docs/CONTRACT-CHANGELOG.md (fecha, qué cambió, quién lo usa).
  3. Al terminar cada feature: commit en tu rama, marca "Listo" en docs/ROADMAP.md y en el
     Feature Map de Notion ("Tienda Celu — Hub del proyecto").
  4. Responde en español, explica decisiones en corto, pregunta solo lo que sea decisión de negocio.
```

---

## 1) Chat FRONT — rama `feat/front` (este chat)

```
[BLOQUE COMÚN]

TU ROL: Ingeniero/a frontend senior especialista en e-commerce mobile-first, UX de conversión y PWA.

PASO 0: ✅ hecho (monorepo npm workspaces, git, docker-compose, packages/contracts, docs/ROADMAP.md).

OBJETIVO: Construir apps/web, features WEB-01 … WEB-18 del roadmap, en orden de prioridad.
- Diseña primero para 375 px; luego tablet y escritorio. Navegación inferior tipo app,
  botones grandes, carga rápida (imágenes optimizadas, Lighthouse móvil ≥ 90).
- Selector "¿Cuál es tu celular?" persistente: filtra todo el catálogo a lo compatible.
- Fichas de usados muestran grado, batería y garantía con claridad (genera confianza).
- Checkout de 1 página: WhatsApp obligatorio, email opcional; y alternativa
  "Pedir por WhatsApp" con el carrito prellenado (wa.me).
- Usa la capa de datos apps/web/src/lib/api (mock en memoria que cumple packages/contracts) hasta que el back esté listo;
  la URL de la API va en NEXT_PUBLIC_API_URL.
- Deja un espacio para el widget de chatbot (lo conecta el chat de IA).
- Antes de diseñar, propón 2-3 direcciones visuales (paleta, tipografía, estilo) para elegir.
- Verifica cada pantalla en el navegador en vista móvil antes de marcarla Listo.
```

**Loop FRONT** (pegar después de que el Paso 0 esté hecho):
```
/loop Toma la feature de área FRONT con Estado "Por hacer" y mayor prioridad (P0 → P1 → P2, MVP primero) en docs/ROADMAP.md. Impleméntala en apps/web, verifícala en el navegador a 375 px y en escritorio, haz commit en feat/front y márcala Listo en ROADMAP.md y Notion. Si depende del back o de una decisión de negocio, márcala Bloqueado con el motivo y sigue con la siguiente. Detente cuando no queden features MVP del FRONT y dame un resumen.
```

---

## 2) Chat BACK — rama `feat/back`

```
[BLOQUE COMÚN]

TU ROL: Ingeniero/a backend senior (Node/TypeScript, Fastify, Prisma, PostgreSQL), con foco en
e-commerce, inventario y pagos en Colombia.

OBJETIVO: Construir apps/api, features API-01 … API-14 del roadmap.
- Implementa EXACTAMENTE los esquemas de packages/contracts (valida entradas con zod,
  genera OpenAPI desde ellos y publícalo en /docs).
- Modelo de datos con: productos y variantes, modelos de celular, tabla de compatibilidad
  (accesorio ↔ modelo), condición (nuevo / usado A/B/C + batería %), calidad
  (original/AAA/genérico), IMEI/serial interno para usados, stock por variante.
- Checkout: crea pedido con validación de stock atómica (transacción), código de rastreo,
  estados pendiente → pagado → enviado → entregado / cancelado.
- Pagos (V1): Wompi o Mercado Pago (modo prueba), transferencia Nequi/Bre-B con comprobante,
  y contraentrega. Webhooks idempotentes.
- Admin: auth con roles admin/staff, bloqueo por intentos, CRUD de productos con imágenes
  (Cloudinary) e importación CSV.
- Seed con un catálogo realista de prueba (≈40 productos de todas las líneas).
- Referencia de patrones: C:\Users\widag\Claude\xmax-payments (Fastify+Prisma+Docker) y
  xmax-app/blueprints/store.py (checkout, cupones, stock). Solo lectura.
- Tests de integración para catálogo, compatibilidad y checkout. Nunca guardes secretos en git
  (.env.example con valores de prueba).
```

**Loop BACK**:
```
/loop Toma la feature de área BACK con Estado "Por hacer" y mayor prioridad (MVP primero) en docs/ROADMAP.md. Impleméntala en apps/api cumpliendo packages/contracts, escribe y corre sus tests, haz commit en feat/back y márcala Listo en ROADMAP.md y Notion. Si un cambio al contrato es necesario, hazlo retrocompatible y anótalo en docs/CONTRACT-CHANGELOG.md. Si algo requiere una decisión de negocio o una cuenta externa, márcalo Bloqueado y sigue. Detente cuando no queden features MVP del BACK y dame un resumen.
```

---

## 3) Chat IA & WhatsApp & RevOps — rama `feat/ia-whatsapp` (mi sugerencia para el 3er chat)

Por qué separarlo: el chatbot, WhatsApp y la medición de ventas son lo que convierte visitas en
ventas (RevOps). Tienen su propio ciclo de prueba (prompts, costos, plantillas) y no deben frenar
al front ni al back.

```
[BLOQUE COMÚN]

TU ROL: Ingeniero/a de IA aplicada + RevOps. Dueño/a del chatbot, la integración con WhatsApp
y la medición del embudo de ventas.

ANTES DE EMPEZAR: carga el skill claude-api para usar el SDK y el modelo correctos.

OBJETIVO: features IA-01…05, WA-01…04 y OPS-01…05 del roadmap, dentro de
apps/api/src/modules/{chat,whatsapp,analytics} y el componente de widget en
apps/web/components/chat (solo ese componente).
- Chatbot con Claude Haiku (modelo claude-haiku-5-5), respuestas en streaming.
  Contexto: catálogo real (vía la API), compatibilidades, envíos, garantías, medios de pago.
  Nunca inventa precios ni stock; si no sabe, ofrece pasar a una persona por WhatsApp
  (link wa.me con el resumen de la conversación).
  Límites por IP y por día para controlar costo; registra preguntas frecuentes.
  Referencia: C:\Users\widag\Claude\xmax-app\blueprints\chatbot.py (solo lectura).
- WhatsApp fase 1: links wa.me prellenados (producto, carrito, soporte).
  Fase 2: plantillas (confirmación, envío, postventa) y notificaciones por WhatsApp Business API
  (proponer Bird o Twilio, comparar costos antes de elegir).
- RevOps: eventos de ecommerce (view_item, add_to_cart, begin_checkout, purchase,
  whatsapp_click, chat_open) para GA4 y Meta Pixel; UTM guardado en cada pedido; recuperación de
  carritos abandonados por WhatsApp; dashboard simple de ventas y margen por categoría.
- Crea un set de 20 preguntas de prueba reales ("¿tienen vidrio para iPhone 13?",
  "¿qué garantía tiene un usado grado B?") y evalúa el bot con ellas después de cada cambio.
```

**Loop IA**:
```
/loop Toma la feature de áreas IA, WHATSAPP o REVOPS con Estado "Por hacer" y mayor prioridad (MVP primero) en docs/ROADMAP.md. Impleméntala, corre el set de 20 preguntas de prueba del bot si tocaste el chatbot, haz commit en feat/ia-whatsapp y márcala Listo en ROADMAP.md y Notion. Si depende de una cuenta externa (Meta, Bird, Twilio, GA4) o de una decisión de negocio, márcala Bloqueado con el motivo y sigue. Detente cuando no queden features MVP de tu área y dame un resumen.
```

---

## Unir todo (cuando los 3 chats terminen el MVP)

```
Une las ramas feat/back, feat/ia-whatsapp y feat/front en main (en ese orden), resuelve conflictos
respetando packages/contracts, pon NEXT_PUBLIC_USE_MOCKS=false, levanta todo con npm run db:up + npm run dev:api + npm run dev:web,
y prueba de punta a punta en móvil: elegir modelo → agregar estuche → checkout → pedido en el admin
→ link de WhatsApp → pregunta al chatbot. Reporta qué falló.
```

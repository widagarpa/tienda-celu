# apps/web — Tienda (Front)

Dueño: **Chat FRONT** (rama `feat/front`). Next.js 16 (App Router, Cache Components) + TypeScript +
Tailwind 4 + shadcn/ui (`base-nova`, Base UI). Mobile-first, PWA.

> Next.js 16 trae cambios grandes. Antes de usar una API, revisa la guía en
> `node_modules/next/dist/docs/` (ver `AGENTS.md`).

## Comandos (desde la raíz del repo)

```
npm run dev:web                 # http://localhost:3000
npm run typecheck -w apps/web   # genera tipos de rutas + tsc
npm run lint -w apps/web
npm run build -w apps/web
npx shadcn@latest add <componente> -c apps/web
```

## Design system "Vitrina"

Tokens en `src/app/globals.css`. Usa siempre clases de token, nunca colores sueltos:

| Token | Uso |
|---|---|
| `bg-background` / `bg-card` | fondo de página / tarjetas |
| `bg-primary` `text-primary` | azul eléctrico: botones, activo, enlaces |
| `text-muted-foreground` | texto secundario |
| `bg-accent` | hover y seleccionado suave |
| `text-success` | en stock, garantía, info de reacondicionado |
| `bg-sale` | descuentos |
| `bg-whatsapp` | botón de WhatsApp |
| `from-hero-from to-hero-to` | banner principal |

Radios: `rounded-xl` (16 px) tarjetas, `rounded-lg` (12 px) inputs/botones, `rounded-full` chips.
Oscuro automático con `prefers-color-scheme`. Fuente: Plus Jakarta Sans.

## Estructura

```
src/app/                 rutas (/, /buscar, /p/[slug], /carrito, /checkout, /mi-celu) + not-found
src/components/search/   buscador con sugerencias, filtros, orden
src/components/checkout/ formulario y confirmación del pedido
src/components/shell/    header, barra inferior, botón WhatsApp, pantalla "en construcción"
src/components/home/     banner, sellos de confianza, catálogo interactivo de la home
src/components/catalog/  tarjeta y foto de producto
src/components/product/  compra en la ficha (variantes, batería, cantidad)
src/components/cart/     botón agregar, contador, vista del carrito
src/components/ui/       componentes shadcn
src/lib/api/             capa de datos (mock o API real) + regla de envío provisional
src/lib/                 carrito, "mi celu", compatibilidad, formato COP, WhatsApp, helpers de producto
```

## Datos

Todas las páginas leen de `src/lib/api` (nunca de los fixtures directo):

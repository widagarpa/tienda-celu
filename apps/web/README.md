# apps/web — Tienda (Front)

Dueño: **Chat FRONT** (rama `feat/front`). Next.js 16 (App Router) + TypeScript + Tailwind 4, mobile-first, PWA.

> Next.js 16 trae cambios grandes. Antes de usar una API, revisa la guía en
> `node_modules/next/dist/docs/` (ver `AGENTS.md`).

## Comandos (desde la raíz del repo)

```
npm run dev:web                 # http://localhost:3000
npm run typecheck -w apps/web
npm run build -w apps/web
```

## Rutas

| Ruta | Qué es |
|---|---|
| `/` | Home (provisional) |
| `/estilos` | Comparador de direcciones visuales (WEB-02). Se borra al elegir el diseño. |

## Datos

Consume `@tienda-cel/contracts`. Mientras el back no esté listo, usa los fixtures del contrato
(`@tienda-cel/contracts/fixtures`); luego MSW (`NEXT_PUBLIC_USE_MOCKS=true`) y por último la API real.

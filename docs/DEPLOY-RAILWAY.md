# Desplegar Tienda Celu en Railway

La configuración vive en **`.railway/railway.ts`** (Infrastructure as Code de Railway: un archivo para todo el
proyecto). Los `railway.json` por servicio están obsoletos en Railway desde 2026 y dejan de leerse el 1-dic-2026.

```
Proyecto "tienda-celu"  (región Virginia, us-east4: la más cercana a Colombia)
├── Backend
│   ├── postgres   Postgres administrado (con backups)
│   └── api        apps/api · Fastify + Prisma · migraciones antes de cada despliegue · /health/db
└── web            apps/web · Next.js · lee el catálogo de la API al compilar
```

## Costo

- **Plan Hobby: USD 5/mes**, que incluye USD 5 de uso. Una tienda pequeña (base + API + web, poco tráfico) debería
  quedar cerca de ese valor. Solo se cobra extra si el uso pasa de USD 5.
- La cuenta nueva trae **30 días de prueba con USD 5**, sin tarjeta. Para producción hace falta Hobby: el plan
  gratis apaga los servicios cuando no hay visitas y no incluye base de datos administrada.
- En Railway → Usage puedes poner un **límite de gasto** para que nunca cobre más de lo que decidas.

## 1. Cuenta (lo haces tú)

1. Entra a <https://railway.com> → **Login** → **Continuar con GitHub** (con la cuenta dueña del repo
   `widagarpa/tienda-celu`: así después se conecta el despliegue automático).
2. Cuando quieras salir a producción: **Account → Plans → Hobby** y agrega la tarjeta.
3. **Usage → Usage limits**: pon un límite (por ejemplo USD 15) y un aviso por correo.

## 2. Preparar el computador (una vez)

```powershell
npm install -g @railway/cli@latest
```

```powershell
npm install -D railway
```

```powershell
railway login
```

- `railway config plan` / `apply` necesitan la CLI **5.42.1 o más nueva**: el paquete `railway` del proyecto la exige
  y con la 4.31 fallan. Revisa con `railway --version`; si es más vieja, corre el primer comando de arriba.
- En Windows el paquete revisa la versión ejecutando `railway` directamente, y así no encuentra el `railway.cmd` de
  npm: dice "requires Railway CLI 5.42.1" aunque la CLI sea nueva. Indícale el `.exe` en la misma línea (igual con
  `railway config apply`):

  ```powershell
  $env:_ = Join-Path (npm root -g) "@railway\cli\bin\railway.exe"; railway config plan
  ```

  Si no hay nada que cambiar, `plan` responde "Your Railway configuration is already up to date".
- `railway` (el paquete) es el SDK oficial de Railway para leer `.railway/railway.ts`.
- `railway login` abre el navegador para que entres con tu cuenta. Si no se abre: `railway login --browserless` y
  apruebas el código en la página `/activate` que muestra.
- Los comandos `railway` (también `config plan/apply`) van en **tu** terminal de PowerShell: ahí están el login (en el
  administrador de credenciales de Windows) y la CLI actualizada. Las herramientas de Claude con sandbox ven una
  copia vieja de la CLI y responden "Unauthorized"; Claude los corre en tu terminal.

## 3. Crear el proyecto y aplicar la configuración

Desde la carpeta del proyecto:

```powershell
railway init --name tienda-celu
```

```powershell
railway config plan
```

```powershell
railway config apply
```

`plan` solo muestra lo que va a crear (base de datos, `api`, `web` y sus variables) sin tocar nada. Revísalo y
luego `apply` lo crea después de confirmar. **Revisa que el plan no borre nada:** lo que no está en el archivo,
`apply` lo borra en Railway.

Si el proyecto ya existe (otro computador u otra carpeta), en vez de `railway init` enlaza la carpeta una vez:

```powershell
railway link -p 7047cac3-2b95-4a28-9fcc-94dd9b7cf206 -e production -s web
```

## 4. Secretos (en el panel, nunca en el código)

En Railway → servicio **api** → **Variables**:

| Variable | Qué poner |
|---|---|
| `ADMIN_EMAIL` | Correo del administrador del panel |
| `ADMIN_PASSWORD` | Clave fuerte (mínimo 12 caracteres: el seed de producción no acepta menos). Solo se usa para crear el primer admin |
| `CLIENT_IP_SECRET` | Texto aleatorio de 64 caracteres (ver abajo). La web lo toma de aquí solo; no lo pongas en la web |
| `STORE_WHATSAPP_NUMBER` | WhatsApp de la tienda, ej. `573001234567` (BIZ-04) |
| `STORE_ADDRESS` | Dirección de la tienda en Pereira (BIZ-08). Vacía = no se ofrece "recoger en tienda" |
| `STORE_HOURS` | Ej. `Lun a sáb 9:00 a. m. – 7:00 p. m.` |
| `STORE_TRANSFER_ACCOUNTS` | Cuentas Nequi / Bre-B para transferencias |
| `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET` | Llaves de Wompi (BIZ-05). Primero las de prueba (`pub_test_…`) |
| `ANTHROPIC_API_KEY` | Para el chatbot (cuando esté listo) |

Para generar `CLIENT_IP_SECRET` (no lo reutilices en otro lado):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

En el servicio **web** → **Variables**: `NEXT_PUBLIC_WHATSAPP_NUMBER` (el mismo número),
`NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_STORE_LEGAL_NAME` (nombre y cédula/NIT del responsable),
`NEXT_PUBLIC_STORE_EMAIL` y, cuando lo tengas, `GOOGLE_SITE_VERIFICATION`.

## 5. Dominios de Railway y primer despliegue

```powershell
railway domain --service api
```

```powershell
railway domain --service web
```

Cada uno da una dirección `https://….up.railway.app`.

> **Si cambias el dominio de la web** (p. ej. a `tiendacelupereira.up.railway.app`), haz un `railway up` nuevo de la
> web: la dirección de la tienda queda fija al compilar (vista previa al compartir, sitemap, robots y link canónico).
> La API se actualiza sola: sus variables apuntan a la web por referencia (CORS y regreso de Wompi).

`railway up` sube los archivos tal como están en la carpeta, incluidos los cambios sin commit. Por eso se despliega
desde una **copia limpia de `main`**:

```powershell
git archive --format=tar -o "$env:TEMP\tienda-celu-main.tar" main
```

```powershell
Remove-Item "$env:TEMP\tienda-celu-main" -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory "$env:TEMP\tienda-celu-main" | Out-Null; tar -xf "$env:TEMP\tienda-celu-main.tar" -C "$env:TEMP\tienda-celu-main"
```

Luego, en este orden (la web lee el catálogo de la API al compilar):

```powershell
railway up "$env:TEMP\tienda-celu-main" --path-as-root -p 7047cac3-2b95-4a28-9fcc-94dd9b7cf206 -e production -s api -d -m "API desde main"
```

Espera a que la API quede **Active** (verde) y crea el catálogo inicial y el administrador:

```powershell
railway ssh --service api -- npm run db:seed -w apps/api
```

```powershell
railway up "$env:TEMP\tienda-celu-main" --path-as-root -p 7047cac3-2b95-4a28-9fcc-94dd9b7cf206 -e production -s web -d -m "Web desde main"
```

- No hace falta GitHub. Con `-p`, `-e` y `-s` la copia no necesita estar enlazada; `-d` no se queda mostrando los
  logs (míralos en el panel) y `-m` deja una nota en el despliegue.
- `railway variable set CLAVE=valor --service web --environment production` cambia una variable. Ese despliegue,
  igual que `railway redeploy` o el botón **Deploy** del panel, reutiliza la compilación anterior: si cambias una
  `NEXT_PUBLIC_*` o el dominio de la web, hace falta un `railway up` nuevo.
- **Si cambias variables de la API y de la web a la vez:** primero la API, espera a que
  `https://<api>.up.railway.app/health/db` responda `{"ok":true}` y después el `railway up` de la web. La API tiene
  volumen, así que al reiniciarse queda unos segundos sin servicio; si la web compila en ese momento, no puede leer
  el catálogo para las fichas y el despliegue falla (502). Mientras tanto la versión anterior de la web sigue en
  línea, así que basta con repetir el `up` cuando la API responda.

## 6. Probar

- `https://<api>.up.railway.app/health/db` → `{"ok":true}`
- La tienda en `https://<web>.up.railway.app`
- El panel en `/admin` con `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Cambia la clave en **Más → Mi cuenta**.
- La web habla con la API por la red privada de Railway (`API_INTERNAL_URL`, solo en el servidor). Si las páginas
  que leen datos fallan después de desplegar, borra esa variable en el servicio **web**: la web vuelve a usar el
  dominio público de la API.

## 7. Después

- **GitHub (despliegue automático):** cuando apruebes subir el código, descomenta las líneas `source: github(...)`
  en `.railway/railway.ts` y aplica. Cada push a `main` despliega solo.
- **Dominio propio (BIZ-01):** agrega `domains: [...]` al servicio `web` (y `api.tudominio.co` al de la API), aplica
  y crea en tu proveedor de dominio el registro CNAME que muestra Railway. Luego cambia `NEXT_PUBLIC_SITE_URL`.
- **Wompi:** en el panel de Wompi, URL de eventos = `https://<api>/v1/payments/wompi/events`.
- **Backups:** Railway → postgres → **Backups**: activa copias diarias.
- **Ambiente de pruebas:** Railway → **Environments → New → staging** (copia de producción para probar antes).

## Antes de abrir la tienda al público (pendientes)

1. ✅ **Límite de peticiones por cliente (listo).** La web reenvía la IP real del cliente (`X-Real-IP` del edge de
   Railway) firmada con `CLIENT_IP_SECRET` y la API la usa solo si la firma es válida (contrato 0.8.0). Probado en
   local: un cliente que pasa el límite queda bloqueado y otro cliente sigue entrando. Solo falta poner
   `CLIENT_IP_SECRET` en el servicio **api** (la web lo referencia con `${{api.CLIENT_IP_SECRET}}`).
2. ✅ **Comprobantes de pago (WEB-14).** `.railway/railway.ts` monta un **volumen** de 500 MB en `/data` del servicio
   api y `UPLOADS_DIR=/data/uploads`. Con volumen, cada despliegue de la API tiene unos segundos sin servicio.
   Más adelante se puede pasar a un bucket privado (`apps/api/src/lib/storage.ts` es el único archivo a cambiar).
3. **Catálogo real (BIZ-02):** hoy el seed crea productos de ejemplo con fotos de relleno. Para producción conviene
   un seed que cree solo el administrador y cargar los productos reales desde el panel.
4. **Políticas (BIZ-03)** revisadas y variables `NEXT_PUBLIC_STORE_LEGAL_NAME` / `NEXT_PUBLIC_STORE_EMAIL`.

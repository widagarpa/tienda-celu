# Llevar el asistente a WhatsApp e Instagram (propuesta, 2026-12-03)

Nada está conectado ni hay cuentas creadas.

**Decisión del usuario (2026-12-03): camino B, coexistencia en el número actual.** Lo siguiente es que el usuario cree las cuentas (pasos de abajo); el webhook se programa con las claves y la documentación del proveedor elegido.

## Lo que ya sirve para los dos canales

El cerebro ya existe: `runChat` (apps/api/src/modules/chat/service.ts) con las mismas herramientas, reglas y
límites del chat de la web. Para cada canal solo falta un "conector" en la API: un webhook que recibe el mensaje,
llama a `runChat` y responde con el texto (los enlaces `/p/slug` pasan a enlaces completos de la tienda y el
"pasar a humano" se vuelve una etiqueta para que alguien conteste en el mismo chat). Unas 150 líneas por canal.

## WhatsApp: tres caminos

| | A. Cloud API de Meta directo, número nuevo | B. Coexistencia en el número actual (vía 360dialog u otro BSP) | C. Plataforma armada (Wati, Respond.io, Treble) |
|---|---|---|---|
| Número | Uno nuevo (SIM nueva) solo para el bot | El mismo WhatsApp de la tienda: el celular sigue funcionando y el bot contesta en paralelo | Cualquiera |
| Costo fijo | US$ 0 | ~US$ 50/mes (cuota del proveedor; a confirmar al cotizar) | US$ 40–100/mes |
| Por mensaje (Colombia) | Respuestas al cliente: gratis las primeras 1.000/mes por número desde el 1-oct-2026, luego ~US$ 0,0008. Plantillas de marketing ~US$ 0,0125, de servicio ~US$ 0,0008 | Igual a Meta (360dialog dice no recargar; a confirmar) | Meta + recargo |
| Nuestro bot | Sí (webhook propio) | Sí (webhook propio) | Usan su propio bot; el nuestro solo por integración |
| Riesgo | Los clientes tienen que guardar otro número | Meta puede rechazar números nuevos o con poco uso; desvincula los otros dispositivos (WhatsApp Web) | Dependencia del proveedor |

**Recomendación: B (coexistencia en el número actual).** Los clientes ya escriben a ese número desde la web, Instagram
y los links `wa.me`; cambiarlo cuesta ventas. Con el volumen de una tienda local, el costo por mensaje es casi cero
(5.000 respuestas al mes ≈ US$ 3). Si el proveedor o Meta rechaza la coexistencia, caer a A con un número nuevo.

Cuidado con la coexistencia: al conectar, WhatsApp Web y los otros celulares vinculados se desconectan (queda solo
el celular principal). Hay que contarlo a quien atiende.

### Qué tiene que hacer el usuario (WhatsApp)

1. Crear (o usar) el **portafolio comercial de Meta** (business.facebook.com) a nombre del negocio.
2. **Verificar el negocio** en Meta: RUT o cámara de comercio, dirección y teléfono que coincidan, y la web
   publicada. Sin verificar se puede empezar, pero con tope de ~250 conversaciones iniciadas por la tienda al día.
3. Tener el WhatsApp Business del celular en la versión 2.24.17 o más nueva (para coexistencia).
4. Abrir cuenta en el proveedor elegido y hacer su registro guiado ("Embedded Signup") con el número de la tienda.
5. Poner un medio de pago en Meta (solo se cobra lo que pase de lo gratis).
6. Pasarme, **en el `.env` de la carpeta principal** (nunca por el chat), el token y el secreto del webhook.

Después yo: webhook `/v1/whatsapp/webhook` en la API, verificación de firma, respuesta con `runChat`, pruebas, y el
BACK lo despliega con tu OK. WA-02/WA-03 (avisos de estado del pedido) usan la misma conexión con plantillas
aprobadas por Meta.

## Instagram DM

- Requisito: la cuenta @tiendacelupereira como **cuenta profesional** (empresa o creador).
- Va por la **API de Instagram con inicio de sesión de Instagram**: una app de Meta (la misma del punto anterior
  sirve) con el permiso `instagram_business_manage_messages`.
- Ese permiso pide **revisión de Meta** (App Review): describir el uso ("respuestas automáticas en la cuenta propia"),
  un video corto de la app funcionando y la política de privacidad publicada (ya existe `/privacidad`). Suele tardar
  de días a un par de semanas.
- Costo: **gratis** (Meta no cobra los mensajes de Instagram). Solo se puede responder dentro de las 24 h desde el
  último mensaje del cliente.

### Qué tiene que hacer el usuario (Instagram)

1. Pasar la cuenta a profesional si no lo está y vincularla al portafolio comercial de Meta.
2. Dejarme crear la app en modo desarrollo con su cuenta de Meta (o crearla juntos) para probar.
3. Grabar el video para la revisión (te digo qué mostrar) y enviarla.

## Orden sugerido

1. Primero subir el chat de la web a producción (necesita `ANTHROPIC_API_KEY` en Railway) y mirar una semana de
   preguntas reales y costo.
2. WhatsApp con coexistencia.
3. Instagram (la revisión de Meta corre en paralelo mientras tanto).

## Fuentes

- Precios por mensaje: [Meta vía Woztell](https://woztell.com/whatsapp-business-pricing/),
  [Colombia 2026](https://wsmartsender.com/whatsapp-api-pricing/colombia),
  [cambio del 1-oct-2026](https://wsmsg.me/blog/whatsapp-business-api-pricing). Confirmar en la tabla oficial de Meta
  antes de pagar: las cifras de terceros no coinciden del todo.
- Coexistencia: [Meta, onboarding de usuarios de la app](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users),
  [360dialog](https://docs.360dialog.com/docs/hub/embedded-signup/whatsapp-coexistence),
  [Infobip](https://www.infobip.com/docs/whatsapp/manage-integration/coexistence).
- Instagram: [revisión para apps de tu propio negocio](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/app-review/apps-for-your-own-business),
  [permisos](https://developers.facebook.com/docs/permissions).

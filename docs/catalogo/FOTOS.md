# Fotos del catálogo propuesto

- **193 de 213 productos tienen foto** (al 2026-11-25), en `docs/catalogo/fotos/<slug>.webp`: cuadrado blanco de 1200 px, producto centrado y sombra suave.
- Cada foto tiene su fuente (página oficial de la marca), su color y sus notas en `fotos.json`.
- Páginas para revisarlas todas juntas: `revision-fotos/`.
- Cómo se hicieron y cómo repetirlo con productos nuevos: skill `fotos-producto` (`.claude/skills/fotos-producto`).

Antes de publicar:
- **Color**: la lista casi nunca dice el color, así que se usó el que publica la marca. Cambiarlo donde no sea el que tienes.
- **Usados y reacondicionados**: la foto oficial sirve para el modelo; cada unidad debe llevar sus fotos reales.
- **Derechos**: las fotos son de las marcas; úsalas solo para mostrar el producto que vendes.

## Revisar (0)
Ninguna.

## Cambiadas el 2026-11-25 (estaban por revisar)
Comparación en `revision-fotos/antes-y-despues-2026-11-25.jpg` y `-b.jpg`.
- **Samsung Galaxy Watch 8 Classic**: nítida, de frente (página de Samsung Nueva Zelanda, 2400 px).
- **Antena Starlink Mini**: el doble de grande, de la página de especificaciones de Starlink; con más margen para que no se vea borrosa.
- **Motorola Moto G17**: sin el moto tag; gris oscuro, de frente y de espaldas (página de Motorola Irlanda).
- **Motorola Moto G17 Power**: foto del propio G17 Power, sin el moto tag; azul oscuro (página de Motorola Bélgica).
- **Realme C75**: sin el efecto de agua; dorado (página de especificaciones de realme). También existe en negro.
- **ZTE V80 Pro**: más grande y nítida; negro, de espaldas (página de ZTE España). También existe en dorado.

## Nuevas el 2026-11-25
- **iPhone Duo** (en la lista, "DÚOS 512GB"): negro (Night Sky), de la tienda de Apple. También existe en blanco.
- **Nokia 110**: negro; foto oficial de HMD del modelo 2022 (dice NOKIA atrás). La del modelo 2023 (dice HMD) no se pudo limpiar.
- **ZTE Nubia Neo 5 5G** y **ZTE Nubia Neo 5 Pro**: la lista dice "NUBIA NEO 05"; se publican los dos (usuario). Fotos de nubia.com.
- **Tecno Pova 6 Neo** (negro) y **Tecno Pova 6 Pro 5G** (gris): la lista dice "POVA 6 5G"; se publican los dos (usuario). Fotos de tecno-mobile.com. En esa página el Pova 6 Neo no dice 5G.

## Con foto, pero con algo que confirmar
- Cargador Apple original (cabeza): Foto del adaptador de 20 W: confirmar la potencia de la cabeza
- Bose SoundLink Flex: Foto del set de 2 (2.ª generación): confirmar
- Itel A50CS: Foto del itel A50C (la lista dice A50CS)
- JBL PartyBox On-The-Go Essential: La foto trae 2 micrófonos; confirmar cuántos incluye
- JBL Tube Buds: Foto de los JBL Tune Buds 2: confirmar si la lista ("Tube Buds") son los Tune Buds o los Tune Buds 2
- Motorola Moto G 5G: Foto del moto g 5G (2025)
- Cargador Samsung 45W: Foto de la caja (cabeza + cable 5A); es la única oficial con enchufe de patas planas
- Xiaomi Redmi 15: Foto del Redmi 15 5G (mismo diseño)
- Xiaomi Electric Scooter 4 Lite: Foto del 4 Lite (2.ª generación)
- Xiaomi Pad 2: Foto del Redmi Pad 2 (11")
- Xiaomi Pad 9.7: Foto del Redmi Pad 2 9.7
- ZTE Nubia Neo 05 GT: Foto del nubia Neo 5 GT (la lista dice "Neo 05 GT")

## Sin foto (14)
- **Amazon Echo Kids (Alexa)**: Las fotos oficiales del Echo Dot Kids traen fondo de ambiente. Usar foto propia.
- **Amazon Echo Show 8 (Alexa)**: Las fotos oficiales del Echo Show 8 traen fondo de ambiente. Usar foto propia.
- **Portátil Compumax Core i3**: La lista no dice el modelo exacto del portátil Compumax. Confirmar el modelo para buscar la foto.
- **Fly Fy 100**: No hay foto oficial de Fly (solo de otras tiendas). Usar foto propia o pedirla al distribuidor.
- **Tablet Fly Go Pad**: No hay foto oficial de Fly (solo de otras tiendas). Usar foto propia o pedirla al distribuidor.
- **Tablet Fly Go Pad Gamer 4G**: No hay foto oficial de Fly (solo de otras tiendas). Usar foto propia o pedirla al distribuidor.
- **Portátil HP Core i3**: La lista no dice el modelo exacto (solo "HP Core i3 15 pulgadas"). Confirmar el modelo para buscar la foto.
- **Honor Pad X8D**: Honor solo muestra el Pad X8a/X8b; no encontré foto del Pad X8d. Usar foto propia o confirmar el modelo.
- **Portátil Lenovo Core i3**: La lista no dice el modelo exacto (solo "Lenovo Core i3 14 pulgadas"). Confirmar el modelo para buscar la foto.
- **Motorola Moto G5 Plus**: Es el de 2017 (usuario, 2026-11-25). Motorola ya no tiene foto oficial grande. Usar foto propia.
- **Cabeza de cargador Samsung 45W**: No hay foto oficial de la cabeza sola con enchufe de patas planas (las de Samsung son de enchufe europeo o inglés). Desde el 2026-11-25 es la variante "Solo la cabeza" del Cargador Samsung 45W y usa la foto del producto (cabeza + cable); si se quiere, foto propia de la cabeza sola.
- **Tecno MegaPad**: Tecno tiene MegaPad 10 y MegaPad 11: confirmar cuál es (la lista dice 4 GB + 256 GB).
- **Parlante Xiaomi Mi 2 (Google)**: No sé qué modelo es "Mi Google 2": confirmar el nombre exacto.
- **ZTE A57 Pro**: No encontré el "ZTE A57 Pro" (solo existe el nubia A57). Confirmar el modelo.

## Identificados el 2026-11-25: falta buscar la foto (3)
En `fotos.json` quedan como `pendiente`, con el nombre viejo hasta volver a correr `armar_manifiesto.py`.
- **Reloj Itel Fit O23 Plus**: reloj itel Smart Watch Fit O23 Plus (itel-life.com).
- **Reloj Itel Fit 020 Plus**: reloj itel Smart Watch Fit 020 Plus.
- **Infinix XPAD 30E (4G)** (en la lista, "TAB X PAD 30E 4G").

## No se buscó: falta saber qué producto es (3)
- **Dron DJI (Fly More Combo)**: Falta el modelo del dron.
- **Audífonos Honor**: Falta el modelo de los audífonos.
- **Reloj Tecno**: Falta el modelo del reloj.

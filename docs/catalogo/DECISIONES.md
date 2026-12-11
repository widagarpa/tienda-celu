# Decisiones del catálogo (BIZ-02)

Las toma el usuario. Aquí queda lo decidido, para el Excel de revisión y para el script de carga.

| Tema | Decisión | Fecha |
|---|---|---|
| Stock inicial | **5 unidades** de cada producto, por ahora. Después se ajustan en el panel. | 2026-11-25 |
| Ganancia | Fija para celulares y para lo caro; % para lo demás (ver abajo). **Sin redondeo.** Se revisa **fila por fila** en el Excel. | 2026-11-25 |
| CPO | Se publican como **usado grado A con 100 % de batería**. Si una unidad trae menos, se cambia en el panel. Cada CPO es un **producto aparte** ("iPhone 13 CPO"), porque la garantía va por producto. | 2026-11-25 |
| Usados | **No entran en la carga del catálogo.** Se cargan desde el panel cuando cada unidad esté en la tienda, con su grado, su batería y fotos reales. | 2026-11-25 |
| Garantía | **Lo nuevo, 12 meses** (celulares, accesorios, audio, consolas). **Lo usado y el CPO, 6 meses.** | 2026-11-25 |
| Categorías | Se carga ya lo que cabe en las categorías de hoy. Al BACK se le piden las categorías nuevas y la subcategoría; lo demás se carga cuando estén (están en producción desde el 2026-12-01). | 2026-11-25 |
| Productos de demostración | Los 45 del seed que hay en producción se **desactivan todos** antes de la carga real (`scripts/desactivar_demo.py`). No se borran: se pueden volver a activar en el panel. | 2026-11-25 |
| Estuches y vidrios | Los sube el usuario más adelante, por referencia y con sus fotos. Mientras tanto esas secciones quedan vacías. | 2026-11-25 |
| Palabra | Se dice **"usado"**, no "reacondicionado", en toda la tienda y en el Excel. El valor interno del contrato (`reacondicionado`) no cambia. | 2026-12-02 |
| Palabra | Se dice **"estuche"** (o case, funda), nunca "forro": en Pereira suena mal. La clave interna `forros` del contrato no cambia. | 2026-12-02 |
| Modelo de cada celular | La carga crea el modelo que falte ("¿Cuál es tu celular?") y liga cada celular al suyo: 93 modelos nuevos. Marca aparte y sin "CPO"; conector solo en los iPhone (del 15 en adelante USB-C), los demás se ponen en el panel. Un celular que ya tiene modelo no se toca. | 2026-12-11 |

## Ganancia

Lo que dijo el usuario (2026-11-25):
- **Celulares:** ganancia fija según la gama. Gama baja, $50.000 o $75.000. Gama media, de $75.000 a $100.000.
  Tope de gama, de $100.000 a $200.000.
- **Lo que no es celular:** 33 %, 45 % o 65 % sobre el precio de lista.
- **Lo que no es celular y cuesta más de $500.000** (tablets, computadores, consolas, scooters, relojes, parlantes
  grandes): fija, como los celulares.
- Sin redondeo.
- Ajuste del 2026-11-25: las **tablets** llevan siempre ganancia fija, como los celulares, y la fija empieza **desde
  $500.000** (no "más de"). Así ningún producto queda más caro que otro que en la lista cuesta más.

Propuesta inicial por precio de lista (`scripts/ganancia.py`). Es solo el punto de partida: el usuario la revisa
fila por fila en las columnas "Ganancia %" y "Ganancia fija" del Excel.

| Precio de lista | Celulares, tablets, y lo demás desde $500.000 |
|---|---|
| Menos de $300.000 | $50.000 (gama baja) |
| $300.000 a $599.999 | $75.000 (gama baja) |
| $600.000 a $1.199.999 | $75.000 (gama media) |
| $1.200.000 a $1.999.999 | $100.000 (gama media) |
| $2.000.000 a $2.999.999 | $100.000 (tope de gama) |
| $3.000.000 a $4.999.999 | $150.000 (tope de gama) |
| $5.000.000 o más | $200.000 (tope de gama) |

| Precio de lista | Lo demás, por debajo de $500.000 |
|---|---|
| Hasta $100.000 | 65 % |
| $100.001 a $300.000 | 45 % |
| $300.001 a $499.999 | 33 % |

## Filas revisadas (2026-11-25)

Lo decidió el usuario; está en `scripts/overrides.py` (`OVR` para nombres y variantes, `DECIDIDO` para lo demás).
- **iPhone con "A"** (15 y 16 de 128 GB, 17 de 256 GB): la "A" es **activado**. Son nuevos y la variante dice "Activado".
- **iPhone 18 Pro de 512 GB:** es **eSIM**, por eso cuesta menos que el de 256 GB con SIM física.
- **iPhone 16 Pro Max CPO:** 256 y 512 GB cuestan lo mismo, así que se publica **solo el de 512 GB**.
- **iPhone 14 Plus CPO:** 128 GB, eSIM.
- **iPad Pro 11" (M5):** 256 GB.
- **AirPods 3 "open box":** salen como nuevos y la variante dice "Caja abierta".
- **Cargadores Samsung:** "cargador" es cabeza + cable USB-C; "cabeza" o "adaptador" es solo la cabeza. Queda un
  producto por potencia (25W y 45W) con las dos variantes. La de 45W sin cable usa la foto del producto.
- **Alcatel 1:** la fila 59 repite la 56 con el mismo precio; se carga solo la 56.
- **Usados:** sus avisos de precio (iPhone 14 Pro, 17 Pro y 17 Pro Max) pasan a "Notas": el precio se pone al
  cargar cada unidad en el panel.

Identificados por el chat CATÁLOGO en las páginas oficiales (si algo no cuadra, se corrige):
- "DÚOS 512GB" es el **iPhone Duo**, el plegable de Apple. En Colombia arranca en $9.199.000 el de 256 GB.
- "FIT O23 PLUS" y "FIT 020 PLUS" son **relojes** itel Smart Watch. Pasan a Relojes y bandas.
- "TAB X PAD 30E 4G" es la **Infinix XPAD 30E**.
- "TECNO MEGA PAD 4/256GB" es la **Tecno MegaPad 10**, la que viene en 4 GB + 256 GB (2026-12-01).
- La **Honor Pad X8d** es la misma tableta que Honor publica como Pad X8b en otros países; lleva esa foto (2026-12-01).
- "FIT 020 PLUS" no existe así en la página de itel: hay un Smart Watch Fit O20 Ultra y un Watch O2O. Queda sin
  foto hasta saber cuál es.

Sin precio en la lista (decidido por el usuario el 2026-12-01, después de buscar el precio en las páginas oficiales):
- **Samsung Galaxy A07 4 GB + 64 GB: $465.000.** Samsung Colombia ya no lo vende, así que no tiene precio oficial; queda
  un poco por debajo del de 4 GB + 128 GB ($480.000).
- **iPhone 18 Pro Max 256 GB: $6.199.000**, el precio sugerido en Colombia (Apple no tiene tienda en línea aquí; lo
  publican iShop y Jumbo). Ktronix lo tiene a $5.889.010.
- **iPhone 15 Pro CPO 256 GB:** precio de lista $3.450.000 (lo dio el usuario el 2026-12-02; la lista decía $2.500.000),
  venta $3.600.000. El 15 Pro nuevo de 128 GB sigue en $2.350.000 de lista ($2.450.000 de venta).
- En `overrides.py` el precio de lista queda estimado (venta menos la ganancia fija del tramo). Si el mayorista da
  el precio real, se cambia ahí.

Siguen en "Revisar" (4), **fuera de la tienda por ahora** (usuario, 2026-12-02):
- La Fly Go Pad con teclado y mouse aparece dos veces, a $450.000 y a $500.000.
- Falta el modelo: dron DJI (Fly More Combo), audífonos Honor, reloj Tecno.

## Modelos dudosos y fotos (2026-11-25)

Lo decidió el usuario después de revisar las fotos:
- **"NUBIA NEO 05 256GB + ACCESORIOS"** es el **ZTE Nubia Neo 5 5G** y **"POVA 6 5G 8/256GB"** es el **Tecno Pova 6
  Neo** (usuario, 2026-12-02). Antes se publicaban también como Neo 5 Pro y Pova 6 Pro 5G; esos dos se apagan en el
  panel ("Visible en la tienda") y el catálogo queda con 185 productos.
- **"MOTO G5 PLUS"** es el Moto G5 Plus de 2017. No hay foto oficial que sirva, así que queda fuera hasta tener una
  propia.
- **Fuera por ahora**, hasta tener foto o saber el modelo: Fly Fy 100, Echo Show 8, Echo Kids, ZTE A57 Pro y el
  parlante Xiaomi "Mi Google 2".
- Fotos nuevas que entran a la carga: iPhone Duo (negro), Nokia 110 (negro), el nubia y el Pova. Las 4
  marcadas "por revisar" (Moto G17, G17 Power, Realme C75, ZTE V80 Pro) se cambiaron por fotos oficiales limpias.

## Qué entra en la primera carga

Una fila entra si cumple todo esto (`scripts/reglas.py`; el Excel lo dice en la columna "¿Primera carga?"):
- No es usado (esos van por el panel). Los CPO sí entran.
- Su categoría ya existe en la tienda: celulares, estuches, vidrios, cargadores, audio, gaming o accesorios y, desde el
  2026-12-01 (contrato 0.14.0), tablets, computadores, relojes, movilidad y otros.
- El producto tiene foto (`ok` o `revisar` en `fotos.json`, en alguna de sus filas). La API pide al menos una foto
  por producto.
- No tiene nada pendiente en la columna "Revisar".
- No se decidió dejarla fuera (fila repetida, o el iPhone 16 Pro Max CPO de 256 GB).

Las 54 filas de categorías nuevas (tablets, computadores, relojes, movilidad y otros) esperaron a que la API y la web
con el contrato 0.14.0 estuvieran desplegadas juntas: la web valida lo que manda la API, y un producto con una
categoría que la web no conoce tumba la tienda. **El BACK las desplegó el 2026-12-01** (main fdd1c26), con las claves
de subcategoría (`reglas.SUBCATEGORIA`; por ejemplo "power-banks" o "telefonos-basicos"). El comando de carga lo
detecta solo: suma 34 productos de las categorías nuevas (los que tienen foto) y, con `--actualizar`, pone la
subcategoría a los ya cargados. Con ella, el Nokia 110, el Nokia 6300 4G y el Alcatel 1041 salen del filtro
"Android". Se corrió primero en local y luego en producción, donde lo corrió el usuario el mismo 2026-12-01: 34 creados
y 148 puestos al día, sin errores. **La tienda queda con 182 productos.**

## Pendiente

Lo hace el usuario a mano (2026-12-02): la ganancia de cada producto, y los estuches y vidrios con sus fotos y sus
celulares compatibles. Edita el Excel desde el acceso directo de su escritorio; antes de rehacerlo hay que pasar sus
cambios a los scripts (`build_xlsx.py` se niega a pisarlo si tiene cambios sin pasar a git).
- Las 4 filas que siguen en "Revisar" (arriba).
- **Destacados del inicio** (opcional): la portada muestra los 24 primeros: primero los disponibles, luego los
  destacados y luego los más recientes. Sin destacados salen los más recientes, así que no queda vacía. Si el
  usuario escoge destacados, salen primero.
- **Para cuando se suban estuches y vidrios:** cada uno necesita sus modelos compatibles ("¿Cuál es tu celular?").
  Hoy hay 16 modelos (iPhone 11 a 16, algunos Galaxy, Redmi y Moto), sin iPhone 17 ni 18; los que falten se crean
  antes en el panel.
- Colores de las fotos: la lista casi nunca dice el color, y la foto usa el que publica la marca (columna "Color en
  la foto").
- Los 16 productos que siguen sin foto (`FOTOS.md`). El 2026-12-01 se consiguieron 4 (Infinix XPAD 30E, Tecno MegaPad 10,
  Honor Pad X8d y el reloj itel Fit O23 Plus) y ese día se cargaron en producción, sin errores: la tienda queda con
  186 productos.

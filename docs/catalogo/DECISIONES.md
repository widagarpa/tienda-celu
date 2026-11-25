# Decisiones del catálogo (BIZ-02)

Las toma el usuario. Aquí queda lo decidido, para el Excel de revisión y para el script de carga.

| Tema | Decisión | Fecha |
|---|---|---|
| Stock inicial | **5 unidades** de cada producto, por ahora. Después se ajustan en el panel. | 2026-11-25 |
| Ganancia | Fija para celulares y para lo caro; % para lo demás (ver abajo). **Sin redondeo.** Se revisa **fila por fila** en el Excel. | 2026-11-25 |
| CPO | Se publican como **reacondicionado grado A con 100 % de batería**. Si una unidad trae menos, se cambia en el panel. | 2026-11-25 |
| Reacondicionados (usados) | **No entran en la carga del catálogo.** Se cargan desde el panel cuando cada unidad esté en la tienda, con su grado, su batería y fotos reales. | 2026-11-25 |
| Categorías | Se carga ya lo que cabe en las categorías de hoy. Al BACK se le piden las categorías nuevas y la subcategoría; lo demás se carga cuando estén. | 2026-11-25 |

## Ganancia

Lo que dijo el usuario (2026-11-25):
- **Celulares:** ganancia fija según la gama. Gama baja, $50.000 o $75.000. Gama media, de $75.000 a $100.000.
  Tope de gama, de $100.000 a $200.000.
- **Lo que no es celular:** 33 %, 45 % o 65 % sobre el precio de lista.
- **Lo que no es celular y cuesta más de $500.000** (tablets, computadores, consolas, scooters, relojes, parlantes
  grandes): fija, como los celulares.
- Sin redondeo.

Propuesta inicial por precio de lista (`scripts/ganancia.py`). Es solo el punto de partida: el usuario la revisa
fila por fila en las columnas "Ganancia %" y "Ganancia fija" del Excel.

| Precio de lista | Celulares, y lo demás de más de $500.000 |
|---|---|
| Menos de $300.000 | $50.000 (gama baja) |
| $300.000 a $599.999 | $75.000 (gama baja) |
| $600.000 a $1.199.999 | $75.000 (gama media) |
| $1.200.000 a $1.999.999 | $100.000 (gama media) |
| $2.000.000 a $2.999.999 | $100.000 (tope de gama) |
| $3.000.000 a $4.999.999 | $150.000 (tope de gama) |
| $5.000.000 o más | $200.000 (tope de gama) |

| Precio de lista | Lo que no es celular, hasta $500.000 |
|---|---|
| Hasta $100.000 | 65 % |
| $100.001 a $300.000 | 45 % |
| $300.001 a $500.000 | 33 % |

## Qué entra en la primera carga

Una fila entra si cumple todo esto (`scripts/reglas.py`; el Excel lo dice en la columna "¿Primera carga?"):
- No es reacondicionado (esos van por el panel). Los CPO sí entran.
- Su categoría ya existe en la tienda: celulares, forros, vidrios, cargadores, audio, gaming o accesorios.
- El producto tiene foto (`ok` o `revisar` en `fotos.json`). La API pide al menos una foto por producto.
- No tiene nada pendiente en la columna "Revisar".

Las 52 filas de categorías nuevas (tablets, computadores, relojes, movilidad y otros) se cargan **solo cuando el BACK
avise** que la API y la web con el contrato nuevo (0.14.0) están desplegadas juntas. La web valida lo que manda la API:
un producto con una categoría que la web no conoce tumba la tienda. El BACK también confirma las claves exactas de la
subcategoría; hasta entonces el catálogo usa los nombres visibles ("Smartphones", "Parlantes"…).

## Pendiente
- Las filas marcadas en "Revisar": precios raros, sin precio, repetidos y modelos por confirmar.
- Colores de las fotos: la lista casi nunca dice el color, y la foto usa el que publica la marca (columna "Color en
  la foto").
- Las 6 fotos por revisar y los 24 productos sin foto (`FOTOS.md`).

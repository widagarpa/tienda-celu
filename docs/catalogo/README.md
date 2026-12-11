# Catálogo propuesto (chat CATÁLOGO)

Hecho a partir de la lista de precios del mayorista (`fuente/Lista_precios_Celu_Pereira.xlsx`, 264 filas).

| Archivo | Qué es |
|---|---|
| `DECISIONES.md` | Lo que decidió el usuario (stock, ganancia, CPO, usados, categorías) y qué entra en la primera carga. |
| `Catalogo_propuesto.xlsx` | Para revisar con el usuario. Hoja "Catálogo": categoría, subcategoría, producto, variante, condición, precio de lista, ganancia propuesta por fila (columnas amarillas "Ganancia %" o "Ganancia fija"), precio de venta (fórmula), si entra en la primera carga, foto y color, y "Revisar" (lo que falta decidir). Hoja "Decisiones": lo decidido y lo pendiente, con la tabla de la ganancia propuesta. |
| `catalogo-propuesto.json` | Lo mismo en datos (`items` con `ganancia` y `precioVenta`, `categorias`, `reglasGanancia`), para el script de carga. |
| `fotos.json` | Una foto por producto: estado (`ok`, `revisar`, `sin-foto`, `omitido`), fuente oficial, color y notas. |
| `FOTOS.md` | Resumen de las fotos: cuáles revisar, cuáles no tienen y por qué. |
| `fotos/`, `revision-fotos/` | Las 187 fotos listas (WebP, 1200 px) y las páginas para revisarlas. **No van a git** (ver `.gitignore`); viven solo en la carpeta de este chat. |
| `scripts/` | `normalizar_catalogo.py` (lista → JSON, con correcciones en `overrides.py`), `ganancia.py` (reglas de la ganancia y correcciones fila por fila), `reglas.py` (qué entra en la primera carga: stock, CPO, categorías) y `build_xlsx.py` (JSON + `fotos.json` → Excel). |

Rehacer el JSON y el Excel después de cambiar la lista o las correcciones. El usuario edita el Excel desde un acceso directo en su escritorio: `build_xlsx.py` no lo pisa si tiene cambios sin pasar a git (`--forzar` lo pisa). **Si el usuario editó el Excel, antes
hay que pasar sus cambios a los scripts** (la ganancia a `GANANCIA_FILAS` en `ganancia.py`, nombres a
`overrides.py`); si no, se pierden al rehacerlo.

```
python -I docs/catalogo/scripts/normalizar_catalogo.py docs/catalogo/fuente/Lista_precios_Celu_Pereira.xlsx docs/catalogo/catalogo-propuesto.json
python -I docs/catalogo/scripts/build_xlsx.py docs/catalogo/catalogo-propuesto.json docs/catalogo/Catalogo_propuesto.xlsx
```

Las fotos se hacen con la skill `fotos-producto` (`.claude/skills/fotos-producto`, scripts de tandas en `lotes/`).

## Cargar a la tienda

`scripts/cargar_catalogo.py` crea en la tienda, por la API del panel, los productos con "Sí" en "¿Primera carga?"
(con el contrato 0.14.0: 224 filas, 185 productos). Sube sus fotos a Cloudinary por la API y deja un registro en `cargas/`,
que no va a git. Sin `--cargar` solo simula. No repite: salta los productos que ya existen (mismo slug).

En local (API de :4000, con el usuario de desarrollo del README de la API):

```
python -I docs/catalogo/scripts/cargar_catalogo.py            # simula
python -I docs/catalogo/scripts/cargar_catalogo.py --cargar   # carga
```

En producción, solo con el OK del usuario, que lo corre en su terminal: el script pide el correo y la clave del panel,
sin mostrar la clave, y antes de crear nada pide escribir CARGAR. Con `--actualizar`, después de la clave revisa uno por
uno los productos que ya están: en producción tarda 1 o 2 minutos y va mostrando el avance. La API y la web de producción corren el contrato
0.14.0 desde el 2026-12-01 (dato del BACK), y la API ya tiene Cloudinary.

```
python -I docs/catalogo/scripts/cargar_catalogo.py --api https://api-production-3a29638e.up.railway.app --produccion
python -I docs/catalogo/scripts/cargar_catalogo.py --api https://api-production-3a29638e.up.railway.app --produccion --cargar
```

Orden en producción (los pasos 1 a 3 se hicieron el 2026-11-25 y el 4, el 2026-12-01), cada paso primero sin la última opción, para simular:
1. El BACK une a `main` y despliega la API con el arreglo del filtro iPhone / Android (`feat/back` 9eb4003), con el
   OK del usuario. Si se desactivan los de demostración antes, esos filtros quedan vacíos hasta ese despliegue.
2. `desactivar_demo.py --api … --produccion --desactivar`: desactiva los 45 productos de demostración del seed
   (decisión del 2026-11-25). Pide escribir DESACTIVAR.
3. `cargar_catalogo.py --api … --produccion --cargar`: crea el catálogo.
4. Con el contrato 0.14.0 (desplegado el 2026-12-01): `cargar_catalogo.py --api … --produccion --actualizar --cargar`:
   crea los 34 productos de las categorías nuevas y pone al día los demás (subcategoría y el conector USB-C del
   cargador de MacBook). Hecho el 2026-12-01: 34 creados y 148 puestos al día, sin errores (182 productos en la tienda).

Después de cambiar precios o datos en el catálogo (por ejemplo, tras la revisión de la ganancia), `--actualizar`
pone al día lo que ya está cargado: precio y condición de las variantes, garantía, calidad, conector y nombre.
Nunca toca el stock ni borra nada. Con `--actualizar --fotos` también cambia la foto principal cuando la del
catálogo cambió, pero solo si la que está la puso el script; una foto subida a mano en el panel no se toca.

Si en local alguien corre `npm run db:seed`, se borra la carga, porque el seed vacía las tablas. Para recuperarla
basta con volver a correr el script: las fotos no se suben otra vez, porque sus links quedan en `cargas/`.

Cómo queda cada producto (`scripts/reglas.py`):
- **Calidad:** "original" en todo lo que no es celular, como pone el panel por defecto.
- **Conector:** cables, EarPods y adaptador HDMI, para el filtro "¿Cuál es tu celular?".
- **Modelo de celular:** cada celular queda ligado a su modelo; si no existe, el script lo crea (`reglas.modelo_celular`).
  Uno que ya tiene modelo puesto en el panel no se toca.
- **CPO:** cada CPO es un producto aparte, "iPhone 13 CPO".
- **Garantía:** 12 meses lo nuevo y 6 meses el CPO, según la condición.
- **Categorías nuevas y subcategoría (contrato 0.14.0):** el script pregunta a la API si ya acepta
  `category=tablets`. Si la acepta, suma las categorías nuevas y manda la clave de subcategoría
  (`reglas.SUBCATEGORIA`). Con `--actualizar` también se la pone a los productos que ya estaban. Si no la acepta,
  hace lo mismo de siempre.

# Catálogo propuesto (chat CATÁLOGO)

Hecho a partir de la lista de precios del mayorista (`fuente/Lista_precios_Celu_Pereira.xlsx`, 264 filas).

| Archivo | Qué es |
|---|---|
| `DECISIONES.md` | Lo que decidió el usuario (stock, ganancia, CPO, reacondicionados, categorías) y qué entra en la primera carga. |
| `Catalogo_propuesto.xlsx` | Para revisar con el usuario. Hoja "Catálogo": categoría, subcategoría, producto, variante, condición, precio de lista, ganancia propuesta por fila (columnas amarillas "Ganancia %" o "Ganancia fija"), precio de venta (fórmula), si entra en la primera carga, foto y color, y "Revisar" (lo que falta decidir). Hoja "Decisiones": lo decidido y lo pendiente, con la tabla de la ganancia propuesta. |
| `catalogo-propuesto.json` | Lo mismo en datos (`items` con `ganancia` y `precioVenta`, `categorias`, `reglasGanancia`), para el script de carga. |
| `fotos.json` | Una foto por producto: estado (`ok`, `revisar`, `sin-foto`, `omitido`), fuente oficial, color y notas. |
| `FOTOS.md` | Resumen de las fotos: cuáles revisar, cuáles no tienen y por qué. |
| `fotos/`, `revision-fotos/` | Las 187 fotos listas (WebP, 1200 px) y las páginas para revisarlas. **No van a git** (ver `.gitignore`); viven solo en la carpeta de este chat. |
| `scripts/` | `normalizar_catalogo.py` (lista → JSON, con correcciones en `overrides.py`), `ganancia.py` (reglas de la ganancia y correcciones fila por fila), `reglas.py` (qué entra en la primera carga: stock, CPO, categorías) y `build_xlsx.py` (JSON + `fotos.json` → Excel). |

Rehacer el JSON y el Excel después de cambiar la lista o las correcciones. **Si el usuario editó el Excel, antes
hay que pasar sus cambios a los scripts** (la ganancia a `GANANCIA_FILAS` en `ganancia.py`, nombres a
`overrides.py`); si no, se pierden al rehacerlo.

```
python -I docs/catalogo/scripts/normalizar_catalogo.py docs/catalogo/fuente/Lista_precios_Celu_Pereira.xlsx docs/catalogo/catalogo-propuesto.json
python -I docs/catalogo/scripts/build_xlsx.py docs/catalogo/catalogo-propuesto.json docs/catalogo/Catalogo_propuesto.xlsx
```

Las fotos se hacen con la skill `fotos-producto` (`.claude/skills/fotos-producto`, scripts de tandas en `lotes/`).

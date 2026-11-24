# Catálogo propuesto (chat CATÁLOGO)

Hecho a partir de la lista de precios del mayorista (`fuente/Lista_precios_Celu_Pereira.xlsx`, 264 filas).

| Archivo | Qué es |
|---|---|
| `Catalogo_propuesto.xlsx` | Para revisar con el usuario. Hoja "Catálogo": categoría, subcategoría, producto, variante, condición, precio de lista y precio de venta (fórmula: lista + ganancia de la celda C3). La columna "Revisar" marca 50 filas por decidir. Hoja "Decisiones": las preguntas generales. |
| `catalogo-propuesto.json` | Lo mismo en datos (`items`, `categorias`, `ganancia`), para el script de carga. |
| `fotos.json` | Una foto por producto: estado (`ok`, `revisar`, `sin-foto`, `omitido`), fuente oficial, color y notas. |
| `FOTOS.md` | Resumen de las fotos: cuáles revisar, cuáles no tienen y por qué. |
| `fotos/`, `revision-fotos/` | Las 187 fotos listas (WebP, 1200 px) y las páginas para revisarlas. **No van a git** (ver `.gitignore`); viven solo en la carpeta de este chat. |
| `scripts/` | `normalizar_catalogo.py` (lista → JSON, con correcciones en `overrides.py`) y `build_xlsx.py` (JSON → Excel). |

Rehacer el JSON y el Excel después de cambiar la lista o las correcciones:

```
python -I docs/catalogo/scripts/normalizar_catalogo.py docs/catalogo/fuente/Lista_precios_Celu_Pereira.xlsx docs/catalogo/catalogo-propuesto.json
python -I docs/catalogo/scripts/build_xlsx.py docs/catalogo/catalogo-propuesto.json docs/catalogo/Catalogo_propuesto.xlsx
```

Las fotos se hacen con la skill `fotos-producto` (`.claude/skills/fotos-producto`, scripts de tandas en `lotes/`).

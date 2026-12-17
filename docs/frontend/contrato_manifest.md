# Contrato de Publicación `manifest.json` y Rollback Automático · DDR

> **Ubicación canónica de publicación:** `data/releases/<release_id>/manifest.json` (y `data/releases/current/manifest.json`), respaldado en `ObjectStorage` (MinIO S3 / almacenamiento local).  
> **Implementación Pydantic, DuckDB y Rollback:** [app/domain/contracts.py](../../app/domain/contracts.py), [app/domain/events.py](../../app/domain/events.py) y [app/infrastructure/artifacts.py](../../app/infrastructure/artifacts.py)

---

## 1. Estructura exacta de `manifest.json`

Cada ejecución mensual del DAG (ciclo de 28 días) publica un lote cerrado de tablas `.parquet` acompañado de un único `manifest.json` firmado con **SHA-256**. La API valida este archivo con **Pydantic (`extra="forbid"`)** antes de exponer cualquier actualización.

```json
{
  "schema_version": "1.0",
  "release_id": "ddr-2016-05-22-b65",
  "cutoff_date": "2016-05-22",
  "closing_day": 1941,
  "closing_block": 65,
  "generated_at": "2026-12-15T10:30:00Z",
  "model": {
    "model_version": "nb04_catboost_v1",
    "algorithm": "catboost",
    "target": "ratio",
    "model_path": "models/nb04_catboost/catboost_global.cbm",
    "model_sha256": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    "features_count": 33,
    "cat_features": ["item_id", "cell", "period"],
    "seed": 42,
    "trained_at": "2026-11-09T18:55:45Z"
  },
  "metrics": {
    "accepted": true,
    "items_evaluated": 517,
    "review_items": 22,
    "service_level_target": 0.95,
    "excess_reduction_usd": 3280000.0,
    "wape_one_step": 0.093,
    "wrmsse": {
      "one_step": 0.495,
      "chained": 0.748,
      "seasonal_naive": 0.868
    }
  },
  "artifacts": {
    "targets": {
      "path": "data/processed/targets.parquet",
      "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "shape": [592, 10],
      "required_columns": ["item_id", "cell", "abc_class", "xyz_class", "spend_train", "spend_share", "cv_train", "treatment"]
    },
    "forecasts": {
      "path": "data/interim/nb05_test/forecasts.parquet",
      "sha256": "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
      "shape": [6721, 13],
      "required_columns": ["item_id", "block", "step", "units", "imputed", "units_1step", "units_chain", "units_snaive"]
    },
    "item_metrics": {
      "path": "data/interim/nb05_test/item_metrics.parquet",
      "sha256": "ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d",
      "shape": [1034, 14],
      "required_columns": ["item_id", "form", "rmsse_units", "wape_units", "mae_units", "review"]
    },
    "metrics": {
      "path": "data/interim/nb05_test/metrics.parquet",
      "sha256": "e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683",
      "shape": [102, 7],
      "required_columns": ["nivel", "form", "segment", "n_items", "wrmsse", "wape"]
    },
    "curves": {
      "path": "data/interim/nb06_impact/curves.parquet",
      "sha256": "7902699be42c8a8e46fbbb4501726517e86b22c56a189f7625a6da49081b2451",
      "shape": [272, 9],
      "required_columns": ["segment", "forecast", "z", "demand", "captured", "lost", "excess", "service"]
    },
    "readings": {
      "path": "data/interim/nb06_impact/readings.parquet",
      "sha256": "2c624232cdd221771294dfbb310aca000a0df6ac8b66b696d90ef06fdefb64a3",
      "shape": [8, 6],
      "required_columns": ["scenario", "segment", "exceso95_modelo", "exceso95_naive"]
    }
  }
}
```

---

## 2. Diccionario de campos y reglas de validación

| Bloque / Campo | Tipo | Regla estricta en Pydantic | Propósito operativo |
|---|---|---|---|
| `schema_version` | `Literal["1.0"]` | Exactamente `"1.0"` | Evita leer manifiestos con versión incompatible |
| `release_id` | `str` | No vacío (`min_length=3`) | Identificador único para trazabilidad y rollback |
| `cutoff_date` | `date` (`YYYY-MM-DD`) | Fecha ISO válida | Fecha de corte comercial de los datos incluidos |
| `closing_day` / `closing_block` | `int` | Enteros positivos ($\ge 1$) | Último día (`d_1941`) y bloque de 28 días (`65`) cerrados |
| `model.model_version` | `str` | No vacío | Versión trazable del binario entrenado |
| `model.features_count` | `Literal[33]` | Exactamente `33` | Impide *training-serving skew* por omisión de variables |
| `model.cat_features` | `tuple[str, str, str]` | `("item_id", "cell", "period")` | Garantiza el contrato categórico de CatBoost |
| `metrics.accepted` | `Literal[True]` | Debe ser `true` | Rechaza corridas que no aprobaron el Quality Gate |
| `metrics.wrmsse.one_step` | `float` | `0 < one_step < seasonal_naive` | Regla de negocio: nunca promover un modelo peor que repetir el año anterior |
| `artifacts.<key>.path` | `str` | Ruta relativa `.parquet` sin `..` | Impide *path traversal* fuera de la raíz del proyecto |
| `artifacts.<key>.sha256` | `str` | Regex `^[a-f0-9]{64}$` | Integridad criptográfica contra archivos truncados o corruptos |
| `artifacts.<key>.shape` | `tuple[int, int]` | `(filas > 0, columnas > 0)` | Debe coincidir exactamente con los metadatos físicos de PyArrow |
| `artifacts.<key>.required_columns` | `list[str]` | Incluye todas las columnas canónicas | Detecta columnas renombradas o eliminadas aunque el shape coincida |

---

## 3. Mecanismo de Rollback Automático (*Last-Known-Good*)

```mermaid
sequenceDiagram
    participant DAG as Paso 4 DAG (Publicacion)
    participant API as FastAPI (/api/releases/reload)
    participant VAL as ReleaseValidator (Pydantic + PyArrow)
    participant MEM as puntero _active_release (Memoria)

    Note over MEM: Sirviendo Version Sana v1
    DAG->>API: POST /api/releases/reload (nuevo manifest v2)
    API->>VAL: 1. Validar esquema JSON en Pydantic
    API->>VAL: 2. Verificar SHA-256 real en disco
    API->>VAL: 3. Verificar shape y columnas Parquet (PyArrow)
    alt Todo valido (v2 sano)
        VAL-->>API: Snapshot v2 verificado
        API->>MEM: Swap atomico -> _active_release = v2
        API-->>DAG: 200 OK (status: promoted, active: v2)
    else Corrupto, hash distinto o columna alterada
        VAL-->>API: ContractValidationError (motivo detallado)
        Note over MEM: NO se toca _active_release (sigue en v1)
        API-->>DAG: 409 Conflict (rolled_back: true, active: v1, reason: ...)
    end
```

### Garantías del rollback
1. **Cero caída de lectura:** Las consultas de los directivos (`GET /api/overview`, `GET /api/items`, `GET /api/impact`) leen siempre de `_active_release`. Una actualización fallida jamás deja el puntero en `None` ni a medio cargar.
2. **Defensa en tres capas:**
   - **Capa 1 (Contrato lógico — Pydantic):** Rechaza tipos erróneos, campos extra, `accepted = false` o degradación (`WRMSSE >= seasonal_naive`).
   - **Capa 2 (Integridad física — SHA-256):** Rechaza archivos `.parquet` incompletos, corruptos en disco o modificados fuera del DAG.
   - **Capa 3 (Esquema físico — PyArrow):** Inspecciona el footer de cada `.parquet` sin cargar toda la tabla en RAM y verifica que `(num_rows, num_cols)` y los nombres de columnas obligatorias existan realmente.
3. **Auditoría del rechazo:** `GET /api/releases/active` expone tanto la versión activa sana como el registro `last_rejection` (timestamp, `release_id` rechazado y causa exacta) para alertar a Ingeniería de Datos.

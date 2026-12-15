# DAG de Orquestación Productiva · DDR (De Notebooks a Scripts Modulares)

> **Propósito:** Especificar la transición del flujo manual de investigación en Jupyter Notebooks (`01` a `06`) hacia un **DAG (Grafo Acíclico Dirigido)** automatizado de ejecución mensual (cada bloque operativo de **28 días**), reutilizando sin duplicación los módulos validados de `src/`.  
> **Archivo editable en Draw.io:** [dag_orquestacion.drawio](dag_orquestacion.drawio) *(ábrelo en app.diagrams.net o con la extensión Draw.io Integration en VS Code)*.

---

## 1. Diagrama del DAG (Mermaid)

```mermaid
flowchart TD
    TRIG["Disparador Mensual (Cada 28 dias)\nNuevas ventas + precios + calendario\nValida params.toml"]

    subgraph P1["Paso 1 · Preprocesamiento (step_01_preprocess.py)"]
        T11["1.1 Validacion de entrada\nIntegridad referencial de las 3 tablas"]
        T12["1.2 Enmascaramiento pre-lanzamiento\nCeros previos al primer precio -> NaN"]
        T13["1.3 Segmentacion ABC x XYZ\nCortes en train + filtro de historia -> 517 SKUs"]
        T11 --> T12 --> T13
    end

    subgraph P2["Paso 2 · Feature Engineering (step_02_features.py)"]
        T21["2.1 Quiebres tienda por tienda\nUmbral estadistico de rachas de ceros e imputacion"]
        T22["2.2 Agregacion a bloques de 28 dias\nSuma 10 tiendas + limpieza de atipicos + ratio"]
        T23["2.3 Creacion de las 33 variables\nRezagos (1,2,3,13), ventanas (3,6,13) y calendario"]
        T24["2.4 Escalas historicas\nDenominador RMSSE y pesos de gasto"]
        T21 --> T22 --> T23
        T22 --> T24
    end

    subgraph P3["Paso 3 · Inferencia y Reentrenamiento (step_03_model.py)"]
        T31["3.1 Reentrenamiento mensual CatBoost\nAjuste global con bloques cerrados hasta t-1"]
        T32["3.2 Inferencia a 28 dias\nPrediccion ratio_hat -> units_hat = ratio_hat * units_prev"]
        T33["3.3 Deteccion de anomalias (Tukey)\nMarca productos atipicos (22 con review = True)"]
        T34["3.4 Valorizacion financiera\nCurvas nivel de servicio vs. exceso en US$"]
        T31 --> T32
        T32 --> T33
        T32 --> T34
    end

    subgraph P4["Paso 4 · Publicacion Atomica (step_04_publish.py)"]
        T41["4.1 Quality Gate\nChequeo de shapes, 0 nulos en 517 SKUs y metricas"]
        T42["4.2 Serializacion Parquet + SHA-256\nEscritura atomica y firma de manifest.json"]
        T41 --> T42
    end

    CONSUMERS["Consumidores en Solo Lectura\nFastAPI (app/) -> React Control Tower (frontend/)"]

    TRIG --> T11
    T13 --> T21
    T23 --> T31
    T24 --> T33
    T24 --> T34
    T33 --> T41
    T34 --> T41
    T42 --> CONSUMERS
```

---

## 2. Detalle de los 4 pasos del DAG

### Paso 1 · Preprocesamiento (`pipelines/step_01_preprocess.py`)
- **Entradas:** `sales_train_evaluation.csv` (o nuevo cierre de ventas), `sell_prices.csv`, `calendar.csv` y `src/config/params.toml`.
- **Operaciones:**
  1. Verifica continuidad del calendario e integridad referencial entre ventas, precios y semanas `wm_yr_wk` (*fail-fast* ante huérfanos).
  2. Convierte en `NaN` los ceros previos a la primera semana con precio publicado en cada tienda (`pre_launch`) y cualquier dato inválido.
  3. Aplica o carga la segmentación congelada **ABC × XYZ** y filtra los artículos clase A con al menos 39 bloques válidos (**517 SKUs objetivo**, 52,2 % del gasto).
- **Salidas en tránsito:** matrices diarias enmascaradas y catálogo filtrado de 517 SKUs.

### Paso 2 · Feature Engineering (`pipelines/step_02_features.py`)
- **Entradas:** salidas del Paso 1 + `calendar.csv`.
- **Operaciones:**
  1. Detecta rachas largas de ceros con probabilidad $\le 1\%$ **tienda por tienda** e imputa causalmente la demanda oculta por quiebres de stock antes de agregar las 10 tiendas.
  2. Agrupa en bloques de **28 días**, corrige bloques deprimidos/atípicos y calcula la variable objetivo (`ratio = U_t / U_{t-1}`).
  3. Construye las **33 variables** del contrato (`ratio_lag{1,2,3,13}`, ventanas móviles `3, 6, 13` con `mean, std, median, range`, conteos y rezagos de los 4 tipos de eventos, `year`, `period`, `age`, `item_id`, `cell`) más las escalas históricas del *seasonal naive*.
- **Salidas en tránsito:** dataset tabular de *boosting* y escalas RMSSE por artículo.

### Paso 3 · Inferencia y Reentrenamiento (`pipelines/step_03_model.py`)
- **Entradas:** dataset de 33 variables + hiperparámetros fijados en `models/nb04_catboost/meta.json`.
- **Operaciones:**
  1. Reentrena el **CatBoost Regressor global** con todos los bloques cerrados hasta `t-1` (semilla fija `42`).
  2. Predice el `ratio_hat` para el siguiente horizonte de **28 días** y lo transforma a unidades (`units_hat = ratio_hat * units_prev`), junto con el benchmark `seasonal_naive`.
  3. Evalúa errores por artículo y aplica la regla de **Tukey** para marcar automáticamente los **22 productos atípicos** (`review = True`).
  4. Calcula las curvas financieras de disponibilidad vs. exceso/venta perdida en dólares para factores de seguridad `z` de `-1` a `3`.
- **Salidas en tránsito:** tablas de pronósticos, métricas, alertas, curvas de impacto y binario `.cbm` actualizado.

### Paso 4 · Publicación Atómica (`pipelines/step_04_publish.py`)
- **Entradas:** resultados del Paso 3.
- **Operaciones:**
  1. **Quality Gate:** comprueba que existan exactamente 517 artículos pronosticados sin valores nulos, que las dimensiones (`shapes`) coincidan con el contrato y que las métricas estén dentro de rangos válidos. Si falla, aborta la ejecución sin tocar los archivos vigentes en producción.
  2. Escribe de forma atómica los archivos `.parquet` (`targets`, `forecasts`, `item_metrics`, `metrics`, `curves`, `readings`, `item_impact`) y firma `manifest.json` con hashes **SHA-256** y marca temporal `saved_at`.
- **Consumidores:** `app/` (**FastAPI**) valida el manifiesto en solo lectura y sirve los datos a `frontend/` (**React Control Tower**).

---

## 3. Mapa de equivalencia: Notebooks → Scripts y Módulos de `src/`

| Paso | Script modular | Notebooks que reemplaza | Funciones existentes de `src/` invocadas |
|---|---|---|---|
| **1** | `pipelines/step_01_preprocess.py` | `01_data_validation.ipynb`, `03_abc_xyz_train.ipynb` | `config.load_validated_config`, `data.run_data_validation`, `data.apply_masks`, `segmentation.classify_abc`, `segmentation.classify_xyz` |
| **2** | `pipelines/step_02_features.py` | `03b_tratamiento_por_tienda.ipynb` | `store_treatment.*`, `features.aggregate_blocks`, `features.fill_invalid_blocks`, `features.fill_atypical_blocks`, `features.add_lags`, `features.add_rolling`, `features.block_calendar`, `features.boosting_dataset`, `metrics.seasonal_naive_scale` |
| **3** | `pipelines/step_03_model.py` | `04_feature_engineering...ipynb`, `05_evaluacion_backtesting.ipynb`, `06_reporte_final.ipynb` | `modeling.make_booster`, `modeling.save_catboost_model`, `modeling.seasonal_naive`, `metrics.item_errors`, `metrics.tukey_outliers`, `metrics.coverage_by_z`, `metrics.service_reading` |
| **4** | `pipelines/step_04_publish.py` | Persistencia final de `03`, `04`, `05`, `06` | `data.save_tables`, `freeze.freeze`, `freeze.verify_manifest` |
| *N/A* | *(Investigación offline)* | `02_eda_five_years.ipynb`, `03c_tratamiento...ipynb`, `03d_seleccion...ipynb` | No se ejecutan cada mes; sus decisiones e hiperparámetros ganadores ya quedaron congelados en `params.toml` y `meta.json`. |

---

## 4. Esqueleto del orquestador (`pipelines/dag_monthly_ddr.py`)

Compatible directamente con decoradores `@flow` / `@task` de **Prefect** o `PythonOperator` / `@dag` de **Apache Airflow**:

```python
from pathlib import Path
from src.config import load_validated_config
from pipelines.step_01_preprocess import run_preprocess
from pipelines.step_02_features import run_feature_engineering
from pipelines.step_03_model import run_retrain_and_predict
from pipelines.step_04_publish import validate_and_publish


def ddr_monthly_dag(closing_day: int, release_dir: Path) -> dict:
    """Ejecuta el DAG mensual DDR de punta a punta sin ciclos ni estado compartido."""
    cfg = load_validated_config()

    prep = run_preprocess(cfg=cfg, max_day=closing_day)
    feats = run_feature_engineering(cfg=cfg, prep=prep)
    preds = run_retrain_and_predict(cfg=cfg, feats=feats)
    manifest = validate_and_publish(preds=preds, out_dir=release_dir, cfg=cfg)

    return manifest
```

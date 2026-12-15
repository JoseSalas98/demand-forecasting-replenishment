# Arquitectura C4 · DDR Control Tower

> **Modelo:** C4 de Simon Brown (Contexto → Contenedores → Componentes → Mapa de código).  
> **Archivo editable en Draw.io (4 pestañas):** [arquitectura_c4.drawio](arquitectura_c4.drawio)  
> **Principio rector:** La plataforma web consume los artefactos del pipeline analítico DDR (`data/` y `models/`) en modo **estrictamente de solo lectura**, sin duplicar ni reescribir la lógica científica de `src/`.

---

## Nivel 1 · Contexto del sistema (System Context)

Muestra quién utiliza **DDR Control Tower** y con qué sistemas externos se integra.

```mermaid
flowchart TD
    DIR["Directivo / Comité\n(Operaciones y Finanzas)"]
    COMP["Comprador / Planificador\n(Abastecimiento)"]
    DS["Científico de Datos (Jose)\n(Pipeline DDR · Notebooks 01-06)"]

    SYS["DDR Control Tower\n[Sistema de Software]\nVisualización ejecutiva, simulador financiero,\nalertas de revisión y operación del pronóstico"]

    ART["Artefactos DDR (Solo lectura)\n[Almacenamiento de Archivos]\ndata/ (Parquet + manifest.json)\nmodels/nb04_catboost/ (.cbm + meta.json)"]
    ERP["ERP / Sistema de Compras\n[Sistema Externo · Fase 2]\nStock inicial, tiempos de entrega\ny órdenes sugeridas"]

    DIR -->|"Consulta ahorro, KPIs y\nsimula nivel de servicio"| SYS
    COMP -->|"Audita 517 productos,\nrevisa 22 alertas y exporta CSV"| SYS
    DS -->|"Publica artefactos congelados\ny modelo entrenado"| ART
    SYS -->|"Lee y valida contratos\n(SHA-256 y shapes)"| ART
    SYS -.->|"Envía pedidos sugeridos y lee\ninventario real (Fase 2)"| ERP
```

---

## Nivel 2 · Contenedores (Containers)

Descompone **DDR Control Tower** en sus bloques ejecutables y almacenes de datos.

```mermaid
flowchart LR
    USER["Usuarios\n(Directivo / Comprador)"]

    subgraph DDR_APP["DDR Control Tower"]
        SPA["Frontend Web (SPA)\n[React 19 · TypeScript · Vite · Plotly]\n4 vistas ejecutivas + ficha de producto"]
        API["API Backend\n[Python · FastAPI]\nEndpoints REST de solo lectura,\nvalidación de contratos y fallback demo"]
        DB["Almacén Operativo\n[DuckDB]\nConsultas SQL rápidas sobre Parquet\ne historial de simulaciones"]
        BATCH["Motor Batch / Simulador\n[Python · CLI / Cron · Fase 2]\nEjecuta inferencia mensual y monitoreo\nimportando src/ de Jose"]
    end

    FS["Volumen Artefactos DDR\n[Solo lectura]\nParquet nb03b/nb05/nb06,\ntargets.parquet y catboost_global.cbm"]
    SRC["Librería de Dominio\n[src/ de Jose]\nfeatures.py, modeling.py, metrics.py"]

    USER -->|"HTTPS / Navegador"| SPA
    SPA -->|"JSON / REST (/api/*)"| API
    API -->|"Consultas analíticas"| DB
    API -->|"Lee manifiestos y tablas"| FS
    DB -->|"Escaneo directo de Parquet"| FS
    BATCH -->|"Importa lógica oficial"| SRC
    BATCH -->|"Lee modelo .cbm + meta.json"| FS
    BATCH -->|"Escribe predicciones y alertas"| DB
```

| Contenedor | Tecnología | Responsabilidad | Fase |
|---|---|---|---|
| **Frontend Web (SPA)** | React 19, TypeScript, Vite, `react-plotly.js` | Interfaz ejecutiva y operativa (Resumen, Simulador, Productos, Ficha y Aval) | Fase 1 |
| **API Backend** | Python 3.12, FastAPI, Pydantic | Valida integridad de artefactos y expone JSON limpio al frontend | Fase 1 |
| **Almacén Operativo** | DuckDB | Lee Parquet nativamente sin ETL pesado; guarda historial de ejecuciones | Fase 1–2 |
| **Motor Batch / Simulador** | Python + `src/` | Corre inferencia cada bloque de 28 días y calcula error móvil / drift (PSI) | Fase 2–3 |

---

## Nivel 3 · Componentes (Components)

### 3A · Componentes del Backend (`FastAPI`)

```mermaid
flowchart TD
    SPA["Frontend SPA"]

    subgraph API_CONTAINER["API Backend (FastAPI)"]
        R_OV["Router Overview\nGET /api/overview"]
        R_IT["Router Productos\nGET /api/items y /api/items/{id}"]
        R_IM["Router Impacto\nGET /api/impact"]
        R_LN["Router Linaje\nGET /api/lineage"]

        SVC_OV["OverviewService\nKPIs ejecutivos, embudo y alertas"]
        SVC_IT["ItemsService\nFiltros, orden, serie histórica y CSV"]
        SVC_IM["ImpactService\nCurvas z, interpolación de servicio y ahorro"]
        SVC_LN["LineageService\nEstado de 6 etapas y metadatos del modelo"]

        VAL["ContractValidator\nVerifica SHA-256 de targets.parquet,\nshapes de manifest.json y meta.json"]
        REPO["ArtifactRepository\nDuckDB / PyArrow sobre Parquet\ncon fallback a snapshot demo"]
    end

    FS["Artefactos DDR (Parquet / JSON)"]

    SPA --> R_OV & R_IT & R_IM & R_LN
    R_OV --> SVC_OV
    R_IT --> SVC_IT
    R_IM --> SVC_IM
    R_LN --> SVC_LN

    SVC_OV & SVC_IT & SVC_IM & SVC_LN --> REPO
    SVC_LN --> VAL
    VAL --> REPO
    REPO --> FS
```

### 3B · Componentes del Frontend (`frontend/src/`)

```mermaid
flowchart TD
    SHELL["AppShell y Router\nBarra lateral, cabecera, estado\nde contratos y navegación"]

    P1["ResumenEjecutivoPage\nRecomendación, 4 KPIs, barras\npor perfil y bandeja de alertas"]
    P2["SimuladorFinancieroPage\nSlider de disponibilidad, curva\nventa perdida vs. exceso"]
    P3["ProductosClavePage\nFiltros AX/AY/AZ, buscador,\nordenamiento y tabla de 517 SKUs"]
    P4["FichaProductoPage\nSerie histórica + test, quiebres\nimputados y descarga CSV"]
    P5["GobernanzaPage\n4 pasos de negocio, controles\ny ficha técnica desplegable"]

    CHARTS["PlotlyCharts\nComponentes reutilizables de\nbarras, líneas y curvas (Plotly)"]
    CLIENT["ApiClient (src/lib/api.ts)\nFetch tipado + fallback demo\nsi el backend no responde"]

    SHELL --> P1 & P2 & P3 & P4 & P5
    P3 -->|"Clic en producto"| P4
    P1 & P2 & P4 --> CHARTS
    P1 & P2 & P3 & P4 & P5 --> CLIENT
```

---

## Nivel 4 · Mapa de código y contratos

En C4, el Nivel 4 solo se detalla para las piezas críticas; aquí queda mapeado directamente a la estructura del repositorio:

| Componente | Ubicación en el repositorio | Artefacto / Contrato principal |
|---|---|---|
| **AppShell y Router** | `frontend/src/App.tsx` | Rutas `/`, `/impacto`, `/productos`, `/productos/:id`, `/respaldo` |
| **Vistas React** | `frontend/src/pages/*.tsx` | Consumen tipos de `frontend/src/lib/api.ts` |
| **Gráficas interactivas** | `frontend/src/components/charts/*.tsx` | `react-plotly.js` + `plotly.js` |
| **Cliente HTTP + Fallback** | `frontend/src/lib/api.ts` | `Overview`, `Item`, `ItemDetail`, `ImpactResponse`, `LineageResponse` |
| **API + Validación** | `backend/app/{routers,services,repository}.py` | Valida `data/processed/manifest.json` y `models/nb04_catboost/meta.json` |
| **Lógica analítica oficial** | `src/{data,features,modeling,metrics,freeze}.py` | Importada como dependencia de solo lectura (sin duplicar código) |

---

## Decisiones clave de arquitectura (resumen)

1. **Lectura inmutable de artefactos:** La app nunca escribe en `data/` ni en `models/`, respetando los candados y hashes SHA-256 del pipeline DDR.
2. **Inferencia *batch*, no *online*:** El pronóstico opera en ciclos de 28 días para 517 productos; la API solo sirve resultados precalculados o generados por el proceso mensual, evitando latencia y complejidad innecesaria.
3. **Degradación elegante (*Modo demo*):** Si un entorno de desarrollo o presentación no tiene montada la carpeta `data/` (ignorada por Git), `ApiClient` y `ArtifactRepository` sirven un snapshot verificado con las cifras oficiales del estudio para que la UI nunca se rompa.
4. **Separación de audiencias en UI:** Las vistas principales hablan en lenguaje de negocio (dólares, disponibilidad, alertas), mientras que las métricas técnicas (`WRMSSE`, `SHA-256`, `meta.json`) viven en la sección desplegable de gobernanza.

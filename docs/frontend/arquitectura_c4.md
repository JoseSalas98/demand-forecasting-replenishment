# Arquitectura C4 · DDR Control Tower (Sincronizada con el Código Real)

> **Modelo:** C4 de Simon Brown (Contexto → Contenedores → Componentes → Mapa de código).  
> **Diagrama editable en Draw.io (4 pestañas):** [arquitectura_c4.drawio](arquitectura_c4.drawio)  
> **Trazabilidad OpenSpec:** [openspec/changes/ddr-backend-event-architecture/](../../openspec/changes/ddr-backend-event-architecture/proposal.md)

---

## 1. Estado del Sistema (Transparencia Documental)

| Categoría | Qué existe realmente en el repositorio |
|---|---|
| **Estado actual implementado** | • **Ciencia de datos (`src/`, `notebooks/01–06`):** pipeline completo de José Salas (validación, segmentación ABC×XYZ, tratamiento de quiebres, 33 *features*, CatBoost global `meta.json`, evaluación `nb05_test` e impacto `nb06_impact`).<br>• **Backend monolito modular (`app/`):** FastAPI (`app/api.py`), eventos de dominio (`app/domain/events.py`), contratos Pydantic v2 (`app/domain/contracts.py`), DuckDB embebido (`app/infrastructure/analytics_db.py`), adaptador MinIO S3 y local (`app/infrastructure/storage.py`), bus de eventos (`app/infrastructure/event_bus.py`), registro con rollback (`app/infrastructure/artifacts.py`), Worker en segundo plano (`app/application/worker_service.py`, `app/worker/main.py`) y 15 pruebas `pytest` en verde.<br>• **Frontend SPA (`frontend/src/`):** React 19 + TypeScript + Vertical Slices (`forecasting`, `inventory`, `replenishment`, `alerts`), TanStack Router/Query/Table, Recharts, Zod y 4 pruebas Vitest en verde.<br>• **Contenerización:** `Dockerfile.api`, `Dockerfile.worker`, `frontend/Dockerfile` y `docker-compose.yml` (`minio`, `api`, `worker`, `frontend`). |
| **Funcionalidades pendientes** | • Autenticación OAuth2/JWT y RBAC en endpoints administrativos.<br>• Extensión científica a nivel por tienda (`30.490` series) y segmentos B/C (hoja de ruta de `src/`).<br>• Broker distribuido externo (Redis/RabbitMQ) y PostgreSQL operativo si crece la concurrencia. |
| **Supuestos técnicos** | • Volumen operativo en ciclos batch de 28 días sobre ~517 SKUs clase A.<br>• `src/` es la única fuente de verdad científica y no se reescribe dentro de `app/`. |
| **Riesgos y limitaciones** | • DuckDB embebido soporta un escritor a la vez (el Worker escribe `inference_runs`; la API consulta en lectura o vía cola secuencial).<br>• `data/` y `models/**/*.cbm` están fuera de Git; en ausencia de archivos reales la API responde `source: "demo"` explícito. |
| **Decisiones reversibles vs. irreversibles** | • **Reversibles:** cambiar `InProcessEventBus` por Redis/RabbitMQ; cambiar DuckDB operativo por PostgreSQL; cambiar MinIO por AWS S3.<br>• **Irreversibles (alto costo):** alterar contratos `manifest.json` o duplicar las 33 *features* fuera de `src/`. |

---

## 2. Nivel 1 · Contexto del Sistema (C1)

```mermaid
flowchart TD
    DIR["Directivo / Comité\n[Operaciones y Finanzas]"]
    COMP["Comprador / Planificador\n[Abastecimiento]"]
    DS["Científico de Datos (José Salas)\n[Pipeline DDR · src/ y notebooks/]"]

    SYS["DDR Control Tower\n[Plataforma Dockerizada]\nSPA React + Monolito Modular FastAPI +\nWorker + DuckDB + MinIO"]

    MINIO["MinIO (S3) / Disco Local\n[Almacenamiento de Objetos]\nmodels/nb04_catboost/ (.cbm + meta.json),\nParquet y manifest.json SHA-256"]

    DIR -->|"Simula servicio, ahorro y confianza [HTTPS]"| SYS
    COMP -->|"Audita 517 SKUs, 22 alertas y dispara jobs [HTTPS]"| SYS
    DS -->|"Publica modelo serializado y artefactos"| MINIO
    SYS <-->|"Lee/valida artefactos y guarda releases firmados"| MINIO
```

---

## 3. Nivel 2 · Contenedores Docker (C2)

Definidos en [docker-compose.yml](../../docker-compose.yml):

```mermaid
flowchart LR
    USER["Usuarios\n(Navegador Web)"]

    subgraph DC["Docker Compose (Red DDR)"]
        FE["frontend\n[Nginx + React 19 SPA]\nPuerto 5173 -> 80"]
        API["api\n[FastAPI + Uvicorn · app/main.py]\nPuerto 8000"]
        WRK["worker\n[Worker en 2do plano · app/worker/main.py]\nMisma imagen base que api"]
        MINIO["minio\n[S3 Object Storage]\nPuertos 9000 / 9001"]
        DUCK[("DuckDB Embebido\n[data/analytics/ddr_control.duckdb]\ninference_runs + domain_events + SQL Parquet")]
    end

    SRC["Librería Científica DDR\n[src/ de José Salas]"]

    USER -->|"HTTPS"| FE
    FE -->|"JSON / REST + Zod (/api/*)"| API
    API -->|"Lee Parquet y corridas"| DUCK
    API -->|"Valida SHA-256 / Rollback"| MINIO
    WRK -->|"Consume jobs / eventos"| DUCK
    WRK -->|"Carga .cbm/.json y sube Parquet"| MINIO
    WRK -->|"Preserva contratos y lógica"| SRC
```

---

## 4. Nivel 3 · Componentes y Límites de Responsabilidad

### 4.1 Monolito Modular Backend (`app/`)

| Capa / Módulo | Archivo(s) | Responsabilidad | Límite estricto |
|---|---|---|---|
| **Presentación HTTP** | `app/api.py`, `app/main.py` | Endpoints REST, validación de entrada Pydantic, dispatch de eventos | No ejecuta inferencia pesada ni lee S3 directo |
| **Aplicación / Worker** | `app/application/worker_service.py`, `app/worker/main.py` | Orquesta `InferenceRequested`, verifica idempotencia, carga/valida modelo, genera Parquet/manifest | No conoce detalles HTTP |
| **Dominio** | `app/domain/contracts.py`, `events.py`, `operations.py` | Contratos `ReleaseManifest`, eventos inmutables y consultas operativas DuckDB/demo | Sin dependencias de S3 o red |
| **Infraestructura** | `app/infrastructure/{analytics_db,storage,event_bus,artifacts}.py` | DuckDB, MinIO/Local (`ObjectStorage`), `InProcessEventBus` y rollback atómico | No contiene reglas de negocio |

### 4.2 Flujos clave implementados

1. **Flujo de eventos:** `POST /api/jobs/inference` registra la corrida en DuckDB (`idempotency_key` única) y publica `InferenceRequested` en `InProcessEventBus` → `WorkerService` procesa el evento → emite `InferenceCompleted` + `ReleasePublished` (o `InferenceFailed` / `ModelRolledBack`).
2. **Carga y validación del modelo serializado:** `ArtifactRegistry.verify_model_contract` + `WorkerService._load_and_verify_model` validan `meta.json` (`33` features, categóricas `("item_id", "cell", "period")`) y el checksum `SHA-256` de `catboost_global.cbm` desde `ObjectStorage` antes de inferir.
3. **Inferencia y resultados:** Genera predicciones de unidades (`units_hat = ratio_hat * units_prev`), métricas por SKU y curvas de impacto en `.parquet`, firma `manifest.json` con `SHA-256` y promueve el release mediante `ArtifactRegistry.activate_release` (con rollback automático si falla).

### 4.3 Frontend SPA (`frontend/src/`)
Vertical Slices (`forecasting`, `inventory`, `replenishment`, `alerts`) con capas `presentation → application → domain` e `infrastructure` (HTTP + Zod), compartiendo `shared/` (TanStack Table, Recharts, GlobalFilterBar en URL vía TanStack Router).

---

## 5. Decisiones de Arquitectura (ADRs)

Las 10 decisiones completas viven en [openspec/changes/ddr-backend-event-architecture/design.md](../../openspec/changes/ddr-backend-event-architecture/design.md#L33-L82):

1. **Monolito modular (`app/`):** Evita latencia de red y complejidad distribuida para 517 SKUs en ciclos de 28 días.
2. **Arquitectura orientada a eventos (`InProcessEventBus`):** Desacopla peticiones HTTP de trabajos largos y deja bitácora auditable en DuckDB.
3. **MinIO (`ObjectStorage`):** Almacena `.cbm`, `meta.json`, `.parquet` y `manifest.json` fuera de contenedores efímeros, compatible con S3.
4. **DuckDB embebido (`AnalyticsDatabase`):** Lee Parquet columnar en milisegundos sin servidor Postgres adicional y persiste `inference_runs` y `domain_events`.
5. **Worker basado en la misma aplicación:** Misma imagen Python (`app/` + `src/`) garantizando paridad exacta entre entrenamiento, inferencia y validación.
6. **Sin microservicios ni broker distribuido en esta fase:** Evita sobreingeniería; los puertos `EventBus` y `ObjectStorage` permiten migrar a Redis/Kafka/S3 si escala.
7. **Preservación de `src/` de José Salas:** Prohibido reimplementar las 33 *features* o métricas en `app/`; el contrato `meta.json` es la frontera obligatoria.
8. **Validación y Rollback:** 3 capas (Pydantic v2 + SHA-256 + PyArrow) sobre puntero atómico `_active_release`; ante falla retorna `409 Conflict` y mantiene viva la versión sana.
9. **Idempotencia:** Llave `idempotency_key` única en DuckDB (`inference_runs`) evita ejecuciones y escrituras duplicadas (`deduplicated: true`).
10. **Evolución por volumen/concurrencia:** Si crecen escrituras concurrentes → Postgres para estado operativo + Redis Streams/Celery para el bus + escalado horizontal de `worker`.

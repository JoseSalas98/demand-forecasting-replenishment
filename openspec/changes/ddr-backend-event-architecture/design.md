# Design · Arquitectura Técnica, Flujos y Decisiones (ADRs)

## 1. Arquitectura de Contenedores y Límites de Responsabilidad

| Módulo / Contenedor | Responsabilidad exacta | Qué NO hace |
|---|---|---|
| **`frontend/`** (React SPA) | Visualización ejecutiva/operativa, filtros en URL, validación Zod en frontera HTTP | No calcula ML, no accede a DuckDB ni a MinIO |
| **`app/api.py`** (FastAPI) | Endpoints REST, validación de payloads HTTP, despacho de comandos/eventos | No ejecuta inferencia pesada en hilos HTTP ni lee disco directo |
| **`app/application/`** (`worker_service.py`) | Coordina casos de uso asíncronos: recepción de eventos, idempotencia, carga de modelo e inferencia | No conoce detalles HTTP ni drivers S3 |
| **`app/domain/`** (`contracts.py`, `events.py`, `operations.py`) | Contratos Pydantic v2, entidades de eventos, lógica de lectura y reglas de calidad | Sin dependencias de red o S3 |
| **`app/infrastructure/`** (`storage.py`, `analytics_db.py`, `event_bus.py`, `artifacts.py`) | Adaptadores MinIO (S3), DuckDB embebido, bus de eventos asíncrono/en-proceso y registro atómico con rollback | No contiene reglas de negocio |
| **`app/worker/main.py`** | Proceso worker independiente (mismo código `app/`) que consume eventos de trabajos en segundo plano | No expone servidor HTTP público |
| **`minio`** (Contenedor S3) | Almacén de objetos versionado para `.cbm`, `meta.json`, `.parquet` y `manifest.json` | No ejecuta cómputo |
| **`src/`** (Librería de José Salas) | Fuente única de verdad científica (`features`, `modeling`, `metrics`, `freeze`) | No depende de FastAPI, MinIO ni DuckDB |

---

## 2. Flujos Principales

### Flujo de Eventos y Procesamiento en Segundo Plano
1. El cliente o planificador envía `POST /api/jobs/inference` con `closing_block` e `idempotency_key`.
2. `AnalyticsDatabase` (DuckDB) verifica si `idempotency_key` ya existe en `inference_runs`. Si ya completó, retorna el registro existente (`deduplicated: true`).
3. Si es nuevo, se registra en DuckDB con estado `queued` y el `InProcessEventBus` publica `InferenceRequested`.
4. El **Worker** recibe `InferenceRequested`, transiciona el estado a `running`, descarga/valida el modelo y artefactos vía `ObjectStorage` (MinIO/Local) y `ArtifactRegistry`, ejecuta la inferencia a 28 días, escribe los resultados en almacenamiento y DuckDB, marca el trabajo como `completed` y publica `InferenceCompleted` + `ReleasePublished`.
5. Ante cualquier error de contrato o datos, marca `failed`, publica `InferenceFailed` y preserva intacto el release activo anterior (`ModelRolledBack`).

---

## 3. Decisiones de Arquitectura (ADRs)

### ADR-001 · ¿Por qué se utiliza un monolito modular?
- **Decisión:** Estructurar `app/` como un monolito modular (`api`, `application`, `domain`, `infrastructure`, `worker`) en un solo repositorio Python.
- **Justificación:** El equipo es pequeño y el dominio (517 SKUs en ciclos de 28 días) no justifica latencia de red entre servicios ni despliegue distribuido. Permite compartir contratos Pydantic, el registro de artefactos y las pruebas unitarias sin duplicación.

### ADR-002 · ¿Por qué se utiliza arquitectura orientada a eventos?
- **Decisión:** Desacoplar las solicitudes HTTP de la ejecución de inferencia y validación mediante eventos de dominio (`InferenceRequested`, `InferenceCompleted`, `InferenceFailed`, `ReleasePublished`, `ModelRolledBack`).
- **Justificación:** Cargar modelos, verificar hashes SHA-256 y ejecutar inferencia puede tardar segundos o minutos. Los eventos evitan bloquear los workers HTTP de FastAPI, dejan una bitácora auditable de cada transición de estado y permiten migrar fácilmente a un broker externo en el futuro.

### ADR-003 · ¿Por qué MinIO almacena modelos y artefactos?
- **Decisión:** Usar MinIO (protocolo S3 compatible) como almacén central de `.cbm`, `meta.json`, `.parquet` y `manifest.json`, detrás del puerto `ObjectStorage`.
- **Justificación:** Git ignora `data/` y `models/**/*.cbm` por su tamaño. MinIO desacopla el almacenamiento del sistema de archivos efímero de los contenedores Docker, ofrece versionado de objetos y permite pasar a AWS S3 o GCS en la nube cambiando solo la configuración.

### ADR-004 · ¿Por qué DuckDB se utiliza como motor analítico embebido?
- **Decisión:** Incorporar DuckDB (`app/infrastructure/analytics_db.py`) para consultar archivos Parquet y persistir `inference_runs` / `domain_events`.
- **Justificación:** DuckDB lee Parquet de forma columnar sin levantar un servidor de base de datos pesado (como Postgres + ETL), ejecuta agregaciones en milisegundos y funciona embebido tanto en la API como en el Worker.

### ADR-005 · ¿Por qué se usa un worker basado en la misma aplicación?
- **Decisión:** El Worker (`app/worker/main.py`) corre en su propio contenedor Docker usando exactamente la misma imagen y paquete `app/` + `src/`.
- **Justificación:** Garantiza cero divergencia de versiones de Python, Pydantic, PyArrow o `src/` entre quien entrena/infiere y quien valida/sirve (*training-serving parity*).

### ADR-006 · ¿Por qué no se adoptan microservicios ni un broker distribuido en esta fase?
- **Decisión:** No usar Kafka, RabbitMQ ni múltiples repositorios/servicios independientes ahora.
- **Justificación:** Con 517 artículos y una corrida mensual (o simulaciones puntuales), un broker distribuido añade complejidad operativa innecesaria (*over-engineering*). El puerto `EventBus` y `AnalyticsDatabase` permiten introducir Redis/RabbitMQ más adelante sin tocar `domain/`.

### ADR-007 · ¿Cómo se preserva la lógica científica desarrollada por José Salas?
- **Decisión:** Prohibir reimplementar *features* (`src/features.py`), segmentación (`src/segmentation.py`) o métricas (`src/metrics.py`) dentro de `app/`.
- **Justificación:** `app/` actúa como envoltorio operativo: lee `models/nb04_catboost/meta.json` dinámicamente, verifica las 33 *features* y 3 categóricas, y delega cualquier transformación o cálculo de ratios a `src/`.

### ADR-008 · ¿Cómo se validan versiones, hashes, manifests y rollback?
- **Decisión:** Validación en 3 capas antes de promover un release: (1) Esquema estricto Pydantic v2 (`ReleaseManifest`), (2) Checksum `SHA-256` físico por archivo, (3) Metadatos y columnas reales con PyArrow.
- **Justificación:** Si cualquier capa falla, `ArtifactRegistry` no mueve el puntero atómico `_active_release`, emite `ModelRolledBack` y responde `409 Conflict` manteniendo viva la última versión sana (*Last-Known-Good*).

### ADR-009 · ¿Cómo se garantiza que los trabajos sean idempotentes?
- **Decisión:** Todo trabajo de inferencia exige una `idempotency_key` única persistida en la tabla `inference_runs` de DuckDB.
- **Justificación:** Si un cron, webhook o usuario reintenta la petición tras un timeout de red, el sistema detecta la llave existente y retorna el resultado previo (`deduplicated: true`) sin recalcular ni duplicar filas.

### ADR-010 · ¿Qué decisiones podrían cambiar si aumentan el volumen o la concurrencia?
- **Si aumentan las escrituras concurrentes:** Reemplazar la tabla operativa `inference_runs` en DuckDB por PostgreSQL (manteniendo DuckDB solo para lectura analítica de Parquet).
- **Si aumentan los trabajos pesados en paralelo:** Sustituir `InProcessEventBus` por Redis Streams / Celery / Prefect manteniendo intactos los eventos y casos de uso.
- **Si el catálogo crece de 517 a >50.000 series por tienda:** Escalar el contenedor `worker` horizontalmente particionando por tienda/categoría.

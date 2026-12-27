# Proposal · Evolución Backend DDR: Monolito Modular FastAPI + Eventos + Worker + MinIO + DuckDB

## 1. Problema
El backend actual (`app/`) nació como un prototipo de solo lectura con respuestas simuladas en `OperationsService` y validación básica de archivos locales en `ArtifactRegistry`. No cuenta con:
- Almacenamiento de objetos versionado (MinIO) para modelos serializados (`.cbm`) y artefactos Parquet/JSON.
- Motor analítico embebido (DuckDB) para consultar y servir series de 517 SKUs sin cargar todo en RAM ni duplicar lógica.
- Arquitectura orientada a eventos ni un worker en segundo plano que ejecute validación, carga de modelo, inferencia e idempotencia sin bloquear la API HTTP.
- Orquestación reproducible en contenedores Docker (`api`, `worker`, `minio`, `frontend`).

## 2. Estado actual implementado vs. Cambio propuesto

### Estado actual implementado (antes de este cambio)
- **Ciencia de datos (`src/` y `notebooks/`):** Lógica completa desarrollada por José Salas (validación, segmentación ABC×XYZ congelada en `targets.parquet`, tratamiento de quiebres, 33 *features*, entrenamiento CatBoost global `catboost_global.cbm` + `meta.json`, evaluación `nb05_test` e impacto `nb06_impact`).
- **Backend (`app/`):** Endpoints FastAPI básicos (`/api/health`, `/api/contracts`, `/api/releases/active`, `POST /api/releases/reload`, `/api/overview`, `/api/items`, `/api/items/{id}`, `/api/impact`), modelos Pydantic v2 (`ReleaseManifest`) y rollback automático en memoria sobre disco local.
- **Frontend (`frontend/`):** SPA React + TypeScript + TanStack Router/Query/Table + Recharts + Zod en arquitectura *Vertical Slices*.

### Cambio arquitectónico propuesto
Evolucionar `app/` hacia un **monolito modular orientado a eventos internos** con:
1. **Bus de eventos interno (`app/domain/events.py` + `app/infrastructure/event_bus.py`):** Publica y despacha eventos de dominio (`ReleasePublished`, `InferenceRequested`, `InferenceCompleted`, `InferenceFailed`, `ModelRolledBack`) de forma desacoplada.
2. **Worker en segundo plano (`app/worker/`):** Misma base de código que la API, ejecutando trabajos idempotentes en segundo plano (validación de artefactos desde MinIO, carga verificada del modelo serializado `.cbm` / `meta.json`, inferencia a 28 días invocando `src/` sin duplicar lógica, y publicación atómica).
3. **Almacenamiento en MinIO (`app/infrastructure/storage.py`):** Abstracción `ObjectStorage` con implementación S3/MinIO (`MinioObjectStorage`) y adaptador local para pruebas/desarrollo sin red (`LocalObjectStorage`).
4. **Motor analítico DuckDB (`app/infrastructure/analytics_db.py`):** Consultas SQL sobre Parquet, registro de corridas (`inference_runs`) y control de idempotencia por `idempotency_key`.
5. **Contenerización (`Dockerfile.api`, `Dockerfile.worker`, `docker-compose.yml`):** Despliegue unificado de `minio`, `api`, `worker` y `frontend`.

## 3. Funcionalidades pendientes (fuera de alcance inmediato)
- Autenticación OAuth2/JWT y control de acceso por roles (RBAC) en endpoints administrativos.
- Pronóstico desagregado por tienda individual (`30.490` series) y extensión a segmentos B y C (en hoja de ruta científica de José Salas).
- Broker distribuido externo (Kafka/RabbitMQ) y separación física a microservicios.

## 4. Supuestos técnicos
- El volumen operativo se mantiene en el orden de ~517 SKUs clase A (o unos miles al extender a B/C) en ciclos batch de 28 días.
- La lógica científica de `src/` (`features.py`, `modeling.py`, `metrics.py`, `freeze.py`) es la fuente única de verdad y se invoca sin reescribirse.
- Si `catboost` binario no está instalado en un entorno liviano, el cargador de modelo verifica el contrato (`meta.json` + SHA-256 del `.cbm`) y delega el cálculo de inferencia a un adaptador explícito sin fallar silenciosamente.

## 5. Riesgos y limitaciones
- **Riesgo de desincronización entre `src/` y `app/`:** Mitigado fijando contratos Pydantic (`ModelContractSpec`, `ReleaseManifest`) y pruebas de paridad.
- **Corrupción o carga parcial en MinIO:** Mitigado verificando SHA-256 y esquema PyArrow antes de promover la versión activa en DuckDB/memoria (rollback automático).
- **Concurrencia de escrituras en DuckDB:** Un único archivo DuckDB admite múltiples lectores o un escritor; en esta fase el Worker es el único escritor de `inference_runs` y la API opera en lectura o mediante cola secuencial.

## 6. Decisiones reversibles e irreversibles
- **Reversibles:** Sustituir el bus de eventos en memoria por Redis Streams/RabbitMQ; cambiar el Worker embebido por un servicio independiente; reemplazar DuckDB por PostgreSQL/ClickHouse si crece la concurrencia de escritura; sustituir MinIO por AWS S3/GCS (misma interfaz S3).
- **Irreversibles (de alto costo):** Romper los contratos `manifest.json` o duplicar las 33 *features* de `src/features.py` dentro de `app/`. Por eso se prohíbe expresamente.

## 7. Criterios de aceptación
1. **AC-01 (Trazabilidad OpenSpec):** `proposal.md`, `spec.md`, `design.md` (con ADRs) y `tasks.md` completos y sincronizados con el código real.
2. **AC-02 (Contratos y Rollback):** `ReleaseManifest` validado con Pydantic + SHA-256 + PyArrow; cualquier artefacto corrupto o alterado mantiene intacta la versión sana anterior (`409 Conflict`, `rolled_back: true`).
3. **AC-03 (Flujo de eventos y Worker idempotente):** `POST /api/jobs/inference` encola un evento `InferenceRequested`, el Worker lo procesa en segundo plano, carga/valida el modelo, ejecuta inferencia, guarda resultados en DuckDB/MinIO y emite `InferenceCompleted`. Reenviar el mismo `idempotency_key` no duplica el trabajo.
4. **AC-04 (DuckDB analítico):** `OperationsService` consulta DuckDB sobre los Parquet publicados cuando existen y mantiene el fallback demo etiquetado cuando no hay datos montados.
5. **AC-05 (Pruebas en verde):** Toda la suite `pytest app/tests` pasa sin errores tras los cambios.

# Plan de Implementación y Tareas Verificables · Backend DDR

- [x] T1. Implementar `app/domain/events.py` con `InferenceRequested`, `InferenceCompleted`, `InferenceFailed`, `ReleasePublished` y `ModelRolledBack`.
- [x] T2. Implementar `app/infrastructure/storage.py` (`ObjectStorage`, `MinioObjectStorage`, `LocalObjectStorage`).
- [x] T3. Implementar `app/infrastructure/analytics_db.py` (DuckDB: `inference_runs`, `domain_events` y consultas Parquet).
- [x] T4. Implementar `app/infrastructure/event_bus.py` y conectar `verify_model_contract` (validación SHA-256 de `.cbm` + `meta.json`) en `app/infrastructure/artifacts.py`.
- [x] T5. Implementar `app/application/worker_service.py` y `app/worker/main.py` con inferencia idempotente.
- [x] T6. Actualizar `app/domain/operations.py` (consultas DuckDB sobre Parquet con fallback demo) y `app/api.py` (endpoints `/api/jobs/inference`, `/api/jobs`, `/api/events`).
- [x] T7. Crear `Dockerfile.api`, `Dockerfile.worker`, `frontend/Dockerfile` y `docker-compose.yml`.
- [x] T8. Implementar y ejecutar tests en `app/tests/test_worker_events_duckdb.py` (15/15 pruebas `pytest app/tests` en verde).
- [x] T9. Actualizar `docs/frontend/arquitectura_c4.md`, `docs/frontend/arquitectura_c4.drawio`, `docs/frontend/dag_orquestacion.md` y `docs/frontend/contrato_manifest.md` sincronizados con el código real.

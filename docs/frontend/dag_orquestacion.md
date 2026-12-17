# DAG de Orquestación y Procesamiento en Segundo Plano · DDR

> **Sincronizado con el código real:** `app/domain/events.py`, `app/infrastructure/{event_bus,analytics_db,storage,artifacts}.py`, `app/application/worker_service.py` y `app/worker/main.py`.  
> **Diagrama editable:** [dag_orquestacion.drawio](dag_orquestacion.drawio)

---

## 1. Flujo Event-Driven del Worker en Segundo Plano

```mermaid
flowchart TD
    CMD["POST /api/jobs/inference\n(closing_block, idempotency_key)"] --> IDEM{"1. Control Idempotencia\nDuckDB inference_runs"}
    IDEM -->|"Ya existe"| RET["Retorna corrida previa\ndeduplicated: true"]
    IDEM -->|"Nueva llave"| EVT["2. Publica InferenceRequested\nInProcessEventBus -> DuckDB domain_events"]

    EVT --> WRK["3. WorkerService\n(app/application/worker_service.py)"]
    WRK --> MOD["4. Carga y valida modelo serializado\nmeta.json (33 features, 3 cat.) + SHA-256 .cbm\nObjectStorage (MinIO / Local)"]
    MOD --> INF["5. Inferencia y valorizacion\nunits_hat = ratio_hat * units_prev (517 SKUs)\nPreserva logica cientifica de src/"]
    INF --> PUB["6. Publica .parquet + manifest.json SHA-256\nObjectStorage + disco local"]
    PUB --> VAL["7. ArtifactRegistry.activate_release\nPydantic + SHA-256 + PyArrow"]

    VAL -->|"Valido"| OK["Swap atomico _active_release\nEmite ReleasePublished + InferenceCompleted"]
    VAL -->|"Corrupto o alterado"| RB["Rollback automatico (Last-Known-Good)\nEmite ModelRolledBack + InferenceFailed"]
```

---

## 2. Estado de Implementación: Notebooks → Scripts y Worker

| Componente | Estado actual | Ubicación real en código |
|---|---|---|
| **Worker asíncrono orientado a eventos** | **Implementado** | `app/application/worker_service.py`, `app/worker/main.py` |
| **Idempotencia y bitácora de eventos (DuckDB)** | **Implementado** | `app/infrastructure/analytics_db.py` (`inference_runs`, `domain_events`) |
| **Almacenamiento S3 / Local (MinIO)** | **Implementado** | `app/infrastructure/storage.py` (`MinioObjectStorage`, `LocalObjectStorage`) |
| **Validación de modelo, Parquet y Rollback** | **Implementado** | `app/infrastructure/artifacts.py`, `app/domain/contracts.py` |
| **Orquestación modular de notebooks (`pipelines/step_01…04`)** | **Pendiente** *(propuesta en Issue #7)* | Hoy la preparación científica histórica vive en `src/*.py` y `notebooks/01–06` |

# Specification · Evolución Backend DDR (Eventos, Worker, MinIO, DuckDB)

## Requirement: Modular Monolith Boundaries
The backend application (`app/`) MUST preserve a modular monolith structure with strict dependency boundaries: `api` -> `application` / `domain` -> `infrastructure`, and MUST NOT duplicate scientific logic from `src/`.

### Scenario: Scientific pipeline preservation
- **GIVEN** the backend worker executes feature preparation or forecast post-processing
- **WHEN** `ratio_hat` is converted into predicted units or model metadata is verified
- **THEN** the worker MUST read the 33-feature contract from `models/nb04_catboost/meta.json` and preserve the `units_hat = ratio_hat * units_prev` invariant defined by José Salas in `src/`.

## Requirement: Event-Driven Asynchronous Worker & Idempotency
The backend MUST process background inference and artifact publication jobs asynchronously via domain events (`InferenceRequested`, `InferenceCompleted`, `InferenceFailed`, `ReleasePublished`, `ModelRolledBack`) and guarantee idempotent execution per `idempotency_key`.

### Scenario: Duplicate inference trigger is idempotent
- **GIVEN** an inference job with `idempotency_key = "block-66-v1"` has already completed successfully
- **WHEN** a client or scheduler submits the same `idempotency_key` again to `POST /api/jobs/inference`
- **THEN** the system MUST NOT re-execute the computation or create duplicate result rows, and MUST return the existing `InferenceRunRecord` with `deduplicated: true`.

## Requirement: Object Storage Abstraction (MinIO / S3)
Model binaries (`catboost_global.cbm`), metadata (`meta.json`), `manifest.json`, and Parquet artifacts MUST be accessed through an `ObjectStorage` port (`MinioObjectStorage` for S3/MinIO and `LocalObjectStorage` for local filesystem/testing).

### Scenario: Model binary integrity verification before inference
- **GIVEN** a serialized model artifact stored in MinIO or local storage
- **WHEN** the worker loads the model before running inference
- **THEN** it MUST verify the file exists, check its SHA-256 against `ModelContractSpec.model_sha256` (when declared), and validate `features_count == 33` and `cat_features == ("item_id", "cell", "period")`.

## Requirement: Embedded Analytical Engine (DuckDB)
The backend MUST use DuckDB (`AnalyticsDatabase`) to store `inference_runs` and `domain_events`, and to query Parquet datasets (`forecasts`, `item_metrics`, `curves`, `targets`) without loading entire tables into Python memory when artifacts are present.

### Scenario: Analytical queries read from DuckDB when release is active
- **GIVEN** an active verified release with valid Parquet files
- **WHEN** `OperationsService` serves `/api/overview`, `/api/items`, or `/api/impact`
- **THEN** DuckDB MUST query the Parquet artifacts directly and return `source: "artifacts"`, falling back to `source: "demo"` only when artifacts are absent.

## Requirement: Strict Contract Validation & Automatic Rollback
Every release promotion (`POST /api/releases/reload` or worker publication) MUST validate `ReleaseManifest` with Pydantic, verify SHA-256 checksums, and inspect Parquet schemas via PyArrow, rolling back automatically on any violation.

### Scenario: Corrupted artifact preserves last-known-good version
- **GIVEN** release `v1` is currently active in `ArtifactRegistry`
- **WHEN** release `v2` is promoted with a mismatched SHA-256, altered Parquet columns, or degraded WRMSSE (`one_step >= seasonal_naive`)
- **THEN** promotion MUST fail with `409 Conflict`, `_active_release` MUST remain `v1`, and a `ModelRolledBack` event MUST be recorded.

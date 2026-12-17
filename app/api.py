import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from app.application.worker_service import WorkerService
from app.domain.operations import OperationsService
from app.infrastructure.analytics_db import AnalyticsDatabase
from app.infrastructure.artifacts import ArtifactRegistry
from app.infrastructure.event_bus import InProcessEventBus
from app.infrastructure.storage import LocalObjectStorage, MinioObjectStorage, ObjectStorage


class ReloadReleaseRequest(BaseModel):
    """Solicitud para validar y promover un nuevo manifest.json con rollback automático."""

    model_config = ConfigDict(extra="forbid")

    manifest_path: str = Field(default=ArtifactRegistry.DEFAULT_RELEASE_MANIFEST, min_length=5)


class InferenceJobRequest(BaseModel):
    """Solicitud idempotente para disparar inferencia en segundo plano vía eventos."""

    model_config = ConfigDict(extra="forbid")

    closing_block: int = Field(default=65, ge=1)
    idempotency_key: str = Field(min_length=3)
    model_version: str = Field(default="nb04_catboost_v1", min_length=2)


def _create_storage(root: Path) -> ObjectStorage:
    endpoint = os.environ.get("MINIO_ENDPOINT")
    if endpoint:
        return MinioObjectStorage(
            endpoint=endpoint,
            access_key=os.environ.get("MINIO_ACCESS_KEY", "minioadmin"),
            secret_key=os.environ.get("MINIO_SECRET_KEY", "minioadmin"),
            bucket=os.environ.get("MINIO_BUCKET", "ddr-artifacts"),
            secure=os.environ.get("MINIO_SECURE", "false").lower() == "true",
        )
    return LocalObjectStorage(root / "data/object_store")


def create_app(
    project_root: Path | str | None = None,
    db_path: Path | str | None = None,
    storage: ObjectStorage | None = None,
) -> FastAPI:
    root = Path(project_root or Path(__file__).resolve().parents[1]).resolve()
    db = AnalyticsDatabase(db_path or ":memory:")
    event_bus = InProcessEventBus(db)
    registry = ArtifactRegistry(root, event_bus=event_bus)
    obj_storage = storage or _create_storage(root)
    worker = WorkerService(registry=registry, db=db, storage=obj_storage, event_bus=event_bus)
    operations = OperationsService(registry=registry, db=db)

    app = FastAPI(title="DDR Control Tower API", version="0.2.0")

    @app.get("/api/health")
    def health() -> dict:
        report = registry.report()
        state = registry.release_state()
        return {
            "service": "ddr-api",
            "status": report.status,
            "active_release_id": (
                state["active_release"]["release_id"] if state["active_release"] else None
            ),
            "analytics_engine": "duckdb",
            "read_only": True,
        }

    @app.get("/api/contracts")
    def contracts() -> dict:
        return registry.report().as_dict()

    @app.get("/api/releases/active")
    def active_release() -> dict:
        return registry.release_state()

    @app.post("/api/releases/reload")
    def reload_release(payload: ReloadReleaseRequest | None = None) -> dict:
        target = payload.manifest_path if payload else ArtifactRegistry.DEFAULT_RELEASE_MANIFEST
        result = registry.activate_release(target)
        if not result.promoted:
            raise HTTPException(
                status_code=409,
                detail={
                    **result.as_dict(),
                    "message": (
                        "Actualización rechazada por violación de contrato. "
                        "Se mantiene activa la versión anterior sana (rollback automático)."
                        if result.rolled_back
                        else "Publicación rechazada por violación de contrato."
                    ),
                },
            )
        return result.as_dict()

    @app.post("/api/jobs/inference")
    def trigger_inference(payload: InferenceJobRequest) -> dict:
        return worker.submit_inference_job(
            closing_block=payload.closing_block,
            idempotency_key=payload.idempotency_key,
            model_version=payload.model_version,
        )

    @app.get("/api/jobs")
    def list_jobs(limit: int = Query(default=25, ge=1, le=100)) -> dict:
        return {"jobs": db.list_runs(limit=limit)}

    @app.get("/api/jobs/{job_id}")
    def get_job(job_id: str) -> dict:
        run = db.get_run(job_id)
        if run is None:
            raise HTTPException(status_code=404, detail=f"Job no encontrado: {job_id}")
        return run

    @app.get("/api/events")
    def list_events(limit: int = Query(default=50, ge=1, le=200)) -> dict:
        return {"events": db.list_events(limit=limit)}

    @app.get("/api/overview")
    def overview() -> dict:
        return operations.overview()

    @app.get("/api/items")
    def items(cell: str | None = Query(default=None), review: bool | None = Query(default=None)) -> dict:
        return operations.items(cell=cell, review=review)

    @app.get("/api/items/{item_id}")
    def item(item_id: str) -> dict:
        return operations.item(item_id)

    @app.get("/api/impact")
    def impact(z: float = Query(default=0.0, ge=-1.0, le=3.0)) -> dict:
        return operations.impact(z)

    return app

"""Punto de entrada del contenedor Worker para procesamiento en segundo plano."""

from __future__ import annotations

import os
from pathlib import Path
import time

from app.application.worker_service import WorkerService
from app.infrastructure.analytics_db import AnalyticsDatabase
from app.infrastructure.artifacts import ArtifactRegistry
from app.infrastructure.event_bus import InProcessEventBus
from app.infrastructure.storage import LocalObjectStorage, MinioObjectStorage, ObjectStorage


def build_storage(project_root: Path) -> ObjectStorage:
    endpoint = os.environ.get("MINIO_ENDPOINT")
    if endpoint:
        return MinioObjectStorage(
            endpoint=endpoint,
            access_key=os.environ.get("MINIO_ACCESS_KEY", "minioadmin"),
            secret_key=os.environ.get("MINIO_SECRET_KEY", "minioadmin"),
            bucket=os.environ.get("MINIO_BUCKET", "ddr-artifacts"),
            secure=os.environ.get("MINIO_SECURE", "false").lower() == "true",
        )
    return LocalObjectStorage(project_root / "data/object_store")


def run_worker_loop() -> None:
    root = Path(os.environ.get("DDR_PROJECT_ROOT", Path(__file__).resolve().parents[1])).resolve()
    db_path = os.environ.get("DDR_DUCKDB_PATH", str(root / "data/analytics/ddr_control.duckdb"))
    db = AnalyticsDatabase(db_path)
    bus = InProcessEventBus(db)
    registry = ArtifactRegistry(root, event_bus=bus)
    storage = build_storage(root)
    worker = WorkerService(registry=registry, db=db, storage=storage, event_bus=bus)

    # Mantiene el worker vivo procesando corridas pendientes si llegan vía DuckDB
    poll_seconds = float(os.environ.get("WORKER_POLL_SECONDS", "5"))
    while True:
        pending = [r for r in db.list_runs(limit=10) if r["status"] == "queued"]
        for run in pending:
            worker.submit_inference_job(
                closing_block=run["closing_block"],
                idempotency_key=run["idempotency_key"],
                model_version=run["model_version"],
            )
        time.sleep(poll_seconds)


if __name__ == "__main__":
    run_worker_loop()

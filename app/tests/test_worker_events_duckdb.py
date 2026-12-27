"""Pruebas del monolito modular orientado a eventos, Worker idempotente, DuckDB y Storage."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.api import create_app
from app.infrastructure.analytics_db import AnalyticsDatabase
from app.infrastructure.storage import LocalObjectStorage


def _seed_model_meta(root: Path) -> None:
    src_meta = Path(__file__).resolve().parents[2] / "models/nb04_catboost/meta.json"
    dest = root / "models/nb04_catboost/meta.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(src_meta.read_text(encoding="utf-8"), encoding="utf-8")


def test_event_driven_worker_executes_inference_publishes_parquet_and_serves_duckdb(tmp_path):
    _seed_model_meta(tmp_path)
    storage = LocalObjectStorage(tmp_path / "minio_sim")
    app = create_app(project_root=tmp_path, db_path=":memory:", storage=storage)
    client = TestClient(app)

    # 1. Antes del trabajo, responde modo demo
    pre = client.get("/api/overview").json()
    assert pre["source"] == "demo"

    # 2. Disparar trabajo de inferencia vía evento
    res = client.post(
        "/api/jobs/inference",
        json={"closing_block": 65, "idempotency_key": "cycle-b65-v1"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "completed"
    assert body["deduplicated"] is False
    assert body["items_processed"] == 517

    # 3. Verificar que los Parquet y el manifest.json llegaron al ObjectStorage (MinIO sim)
    keys = storage.list_keys("data/releases/")
    assert any(k.endswith("forecasts.parquet") for k in keys)
    assert any(k.endswith("manifest.json") for k in keys)

    # 4. Verificar que OperationsService ahora consulta DuckDB sobre Parquet reales
    overview = client.get("/api/overview").json()
    assert overview["source"] == "artifacts"
    assert overview["contract_status"] == "verified"
    assert overview["items"] == 517
    assert overview["wrmsse"]["catboost"] == 0.495

    review_items = client.get("/api/items?review=true").json()
    assert review_items["source"] == "artifacts"
    assert review_items["total"] == 22

    # 5. Verificar eventos registrados en DuckDB
    events = client.get("/api/events").json()["events"]
    event_types = {e["event_type"] for e in events}
    assert {"InferenceRequested", "ReleasePublished", "InferenceCompleted"}.issubset(event_types)


def test_duplicate_idempotency_key_does_not_reexecute_worker(tmp_path):
    _seed_model_meta(tmp_path)
    storage = LocalObjectStorage(tmp_path / "minio_sim")
    app = create_app(project_root=tmp_path, db_path=":memory:", storage=storage)
    client = TestClient(app)

    first = client.post(
        "/api/jobs/inference",
        json={"closing_block": 65, "idempotency_key": "idem-key-100"},
    ).json()
    second = client.post(
        "/api/jobs/inference",
        json={"closing_block": 65, "idempotency_key": "idem-key-100"},
    ).json()

    assert first["deduplicated"] is False
    assert second["deduplicated"] is True
    assert second["job_id"] == first["job_id"]
    assert len(client.get("/api/jobs").json()["jobs"]) == 1


def test_worker_fails_cleanly_and_emits_inference_failed_if_model_contract_invalid(tmp_path):
    bad_meta = tmp_path / "models/nb04_catboost/meta.json"
    bad_meta.parent.mkdir(parents=True, exist_ok=True)
    bad_meta.write_text(json.dumps({"features": ["ratio_lag1"], "cat_features": ["item_id"]}), encoding="utf-8")

    storage = LocalObjectStorage(tmp_path / "minio_sim")
    app = create_app(project_root=tmp_path, db_path=":memory:", storage=storage)
    client = TestClient(app)

    res = client.post(
        "/api/jobs/inference",
        json={"closing_block": 65, "idempotency_key": "bad-model-1"},
    ).json()
    assert res["status"] == "failed"
    assert "33 features" in res["error_message"]

    events = client.get("/api/events").json()["events"]
    assert any(e["event_type"] == "InferenceFailed" for e in events)
    assert client.get("/api/overview").json()["source"] == "demo"


def test_duckdb_persists_runs_across_connections(tmp_path):
    db_file = tmp_path / "control.duckdb"
    db1 = AnalyticsDatabase(db_file)
    run, dup = db1.register_run("job-1", "k-1", 65, "v1", status="completed")
    assert dup is False
    db1.close()

    db2 = AnalyticsDatabase(db_file)
    loaded = db2.get_run_by_idempotency_key("k-1")
    assert loaded is not None
    assert loaded["job_id"] == "job-1"
    db2.close()

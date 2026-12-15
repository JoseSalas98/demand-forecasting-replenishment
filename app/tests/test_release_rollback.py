"""Pruebas de validación Pydantic de `manifest.json` y rollback automático ante corrupción."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pandas as pd
import pytest

from app.api import ReloadReleaseRequest, create_app
from app.domain.contracts import CANONICAL_PARQUET_COLUMNS, ReleaseManifest
from app.infrastructure.artifacts import ArtifactRegistry


def _write_parquet_and_spec(root: Path, rel_path: str, columns: tuple[str, ...], rows: int = 3) -> dict:
    full_path = root / rel_path
    full_path.parent.mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame({col: [i for i in range(rows)] for col in columns})
    df.to_parquet(full_path, index=False)
    digest = hashlib.sha256(full_path.read_bytes()).hexdigest()
    return {
        "path": rel_path,
        "sha256": digest,
        "shape": [rows, len(columns)],
        "required_columns": list(columns),
    }


def _build_valid_release(root: Path, release_id: str = "ddr-2016-05-22-v1", prefix: str = "v1") -> str:
    artifacts = {}
    for key, cols in CANONICAL_PARQUET_COLUMNS.items():
        rel_parquet = f"data/releases/{prefix}/{key}.parquet"
        artifacts[key] = _write_parquet_and_spec(root, rel_parquet, cols, rows=4)

    manifest_payload = {
        "schema_version": "1.0",
        "release_id": release_id,
        "cutoff_date": "2016-05-22",
        "closing_day": 1941,
        "closing_block": 65,
        "generated_at": "2026-12-15T10:30:00Z",
        "model": {
            "model_version": "nb04_catboost_v1",
            "algorithm": "catboost",
            "target": "ratio",
            "model_path": "models/nb04_catboost/catboost_global.cbm",
            "model_sha256": "a" * 64,
            "features_count": 33,
            "cat_features": ["item_id", "cell", "period"],
            "seed": 42,
            "trained_at": "2026-11-09T18:55:45Z",
        },
        "metrics": {
            "accepted": True,
            "items_evaluated": 517,
            "review_items": 22,
            "service_level_target": 0.95,
            "excess_reduction_usd": 3280000.0,
            "wape_one_step": 0.093,
            "wrmsse": {
                "one_step": 0.495,
                "chained": 0.748,
                "seasonal_naive": 0.868,
            },
        },
        "artifacts": artifacts,
    }
    manifest_rel = f"data/releases/{prefix}/manifest.json"
    manifest_file = root / manifest_rel
    manifest_file.parent.mkdir(parents=True, exist_ok=True)
    manifest_file.write_text(json.dumps(manifest_payload, indent=2), encoding="utf-8")
    return manifest_rel


def test_pydantic_manifest_validates_clean_release(tmp_path):
    manifest_rel = _build_valid_release(tmp_path)
    raw = json.loads((tmp_path / manifest_rel).read_text(encoding="utf-8"))
    parsed = ReleaseManifest.model_validate(raw)
    assert parsed.release_id == "ddr-2016-05-22-v1"
    assert parsed.metrics.wrmsse.one_step == 0.495
    assert parsed.model.features_count == 33


def test_corrupted_parquet_triggers_automatic_rollback_to_healthy_v1(tmp_path):
    v1_manifest = _build_valid_release(tmp_path, release_id="release-v1", prefix="v1")
    registry = ArtifactRegistry(tmp_path)

    first = registry.activate_release(v1_manifest)
    assert first.promoted is True
    assert registry.active_release.release_id == "release-v1"

    # Crear v2 y corromper bytes de forecasts.parquet después de firmar el SHA-256
    v2_manifest = _build_valid_release(tmp_path, release_id="release-v2-corrupt", prefix="v2")
    (tmp_path / "data/releases/v2/forecasts.parquet").write_bytes(b"corrupted-binary-stream")

    second = registry.activate_release(v2_manifest)
    assert second.promoted is False
    assert second.rolled_back is True
    assert second.active_release_id == "release-v1"
    assert "SHA-256" in second.reason
    assert registry.active_release.release_id == "release-v1"
    assert registry.last_rejection.candidate_release_id == "release-v2-corrupt"


def test_altered_parquet_schema_triggers_automatic_rollback(tmp_path):
    v1_manifest = _build_valid_release(tmp_path, release_id="release-v1", prefix="v1")
    registry = ArtifactRegistry(tmp_path)
    assert registry.activate_release(v1_manifest).promoted is True

    # Crear v2 donde `forecasts.parquet` perdió `units_1step` (reemplazada por `wrong_col`),
    # incluso recalculando su SHA-256 y manteniendo el mismo shape (4, 8)!
    v2_manifest = _build_valid_release(tmp_path, release_id="release-v2-bad-schema", prefix="v2")
    bad_cols = ("item_id", "block", "step", "units", "imputed", "wrong_col", "units_chain", "units_snaive")
    bad_parquet = tmp_path / "data/releases/v2/forecasts.parquet"
    pd.DataFrame({c: [1, 2, 3, 4] for c in bad_cols}).to_parquet(bad_parquet, index=False)
    new_sha = hashlib.sha256(bad_parquet.read_bytes()).hexdigest()

    manifest_data = json.loads((tmp_path / v2_manifest).read_text(encoding="utf-8"))
    manifest_data["artifacts"]["forecasts"]["sha256"] = new_sha
    (tmp_path / v2_manifest).write_text(json.dumps(manifest_data), encoding="utf-8")

    res = registry.activate_release(v2_manifest)
    assert res.promoted is False
    assert res.rolled_back is True
    assert res.active_release_id == "release-v1"
    assert "units_1step" in res.reason
    assert registry.active_release.release_id == "release-v1"


def test_pydantic_rejects_model_worse_than_seasonal_naive(tmp_path):
    v1_manifest = _build_valid_release(tmp_path, release_id="release-v1", prefix="v1")
    registry = ArtifactRegistry(tmp_path)
    assert registry.activate_release(v1_manifest).promoted is True

    v2_manifest = _build_valid_release(tmp_path, release_id="release-v2-degraded", prefix="v2")
    manifest_data = json.loads((tmp_path / v2_manifest).read_text(encoding="utf-8"))
    manifest_data["metrics"]["wrmsse"]["one_step"] = 0.920  # peor que seasonal_naive (0.868)
    (tmp_path / v2_manifest).write_text(json.dumps(manifest_data), encoding="utf-8")

    res = registry.activate_release(v2_manifest)
    assert res.promoted is False
    assert res.rolled_back is True
    assert res.active_release_id == "release-v1"
    assert "seasonal_naive" in res.reason


def test_api_reload_endpoint_returns_409_and_preserves_previous_version(tmp_path):
    from fastapi import HTTPException

    v1_manifest = _build_valid_release(tmp_path, release_id="release-v1", prefix="v1")
    v2_manifest = _build_valid_release(tmp_path, release_id="release-v2-broken", prefix="v2")
    (tmp_path / "data/releases/v2/targets.parquet").unlink()

    app = create_app(tmp_path)
    routes = {route.path: route.endpoint for route in app.routes if hasattr(route, "path")}

    ok = routes["/api/releases/reload"](ReloadReleaseRequest(manifest_path=v1_manifest))
    assert ok["promoted"] is True
    assert ok["active_release_id"] == "release-v1"

    with pytest.raises(HTTPException) as exc_info:
        routes["/api/releases/reload"](ReloadReleaseRequest(manifest_path=v2_manifest))

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail["rolled_back"] is True
    assert exc_info.value.detail["active_release_id"] == "release-v1"
    assert routes["/api/health"]()["active_release_id"] == "release-v1"

import hashlib
import json

from app.infrastructure.artifacts import ArtifactRegistry


def test_resolve_rejects_paths_outside_project(tmp_path):
    registry = ArtifactRegistry(tmp_path)
    try:
        registry.resolve("../outside.json")
    except ValueError:
        pass
    else:
        raise AssertionError("debe rechazar rutas fuera del proyecto")


def test_missing_artifacts_are_degraded(tmp_path):
    report = ArtifactRegistry(tmp_path).report()
    assert report.status == "degraded"
    assert any(item.status == "missing" for item in report.artifacts)


def test_targets_hash_is_verified(tmp_path):
    target = tmp_path / "data/processed/targets.parquet"
    manifest = tmp_path / "data/processed/manifest.json"
    target.parent.mkdir(parents=True)
    target.write_bytes(b"fixture")
    digest = hashlib.sha256(b"fixture").hexdigest()
    manifest.write_text(json.dumps({"artifacts": {"targets": {"sha256": digest}}}), encoding="utf-8")
    check = ArtifactRegistry(tmp_path)._targets_check()
    assert check.status == "verified"

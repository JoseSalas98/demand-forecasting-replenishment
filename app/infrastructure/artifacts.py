"""Registro read-only, validación Pydantic/Parquet/modelo y rollback automático."""

from __future__ import annotations

from datetime import UTC, datetime
import hashlib
import json
from pathlib import Path
from threading import RLock
from typing import TYPE_CHECKING, Any

from pydantic import ValidationError

from app.domain.contracts import (
    ArtifactCheck,
    ContractReport,
    RejectionRecord,
    ReleaseActivationResult,
    ReleaseManifest,
)
from app.domain.events import ModelRolledBack, ReleasePublished

if TYPE_CHECKING:
    from app.infrastructure.event_bus import InProcessEventBus


class ContractVerificationError(RuntimeError):
    """Fallo de integridad o esquema que impide activar una publicación nueva."""


class ArtifactRegistry:
    """Lee artefactos sin mutar el árbol del pipeline y protege la versión activa sana."""

    DEFAULT_RELEASE_MANIFEST = "data/releases/current/manifest.json"

    EXPECTED = {
        "targets": "data/processed/targets.parquet",
        "nb03b_manifest": "data/interim/nb03b_datasets/manifest.json",
        "nb05_manifest": "data/interim/nb05_test/manifest.json",
        "nb06_manifest": "data/interim/nb06_impact/manifest.json",
        "model_meta": "models/nb04_catboost/meta.json",
    }

    def __init__(self, project_root: Path | str, event_bus: InProcessEventBus | None = None):
        self.project_root = Path(project_root).resolve()
        self._event_bus = event_bus
        self._lock = RLock()
        self._active_release: ReleaseManifest | None = None
        self._active_manifest_path: str | None = None
        self._last_rejection: RejectionRecord | None = None

        default_manifest = self.resolve(self.DEFAULT_RELEASE_MANIFEST)
        if default_manifest.exists():
            self.activate_release(self.DEFAULT_RELEASE_MANIFEST)

    @property
    def active_release(self) -> ReleaseManifest | None:
        with self._lock:
            return self._active_release

    @property
    def last_rejection(self) -> RejectionRecord | None:
        with self._lock:
            return self._last_rejection

    def resolve(self, relative_path: str) -> Path:
        candidate = (self.project_root / relative_path).resolve()
        if self.project_root not in candidate.parents and candidate != self.project_root:
            raise ValueError(f"Ruta fuera del proyecto: {relative_path}")
        return candidate

    def read_json(self, relative_path: str) -> dict[str, Any]:
        return json.loads(self.resolve(relative_path).read_text(encoding="utf-8"))

    def sha256(self, relative_path: str) -> str:
        digest = hashlib.sha256()
        with self.resolve(relative_path).open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    def verify_model_contract(
        self,
        meta_rel_path: str = "models/nb04_catboost/meta.json",
        model_rel_path: str | None = None,
        expected_model_sha256: str | None = None,
    ) -> dict[str, Any]:
        """Valida la ficha del modelo serializado (33 features, 3 categóricas) y su SHA-256."""
        meta_file = self.resolve(meta_rel_path)
        if not meta_file.exists():
            raise ContractVerificationError(f"Metadatos del modelo ausentes: {meta_rel_path}")
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        features = meta.get("features", [])
        cat_features = tuple(meta.get("cat_features", []))
        if len(features) != 33:
            raise ContractVerificationError(
                f"Contrato de modelo alterado: se esperaban 33 features, encontradas {len(features)}"
            )
        if cat_features != ("item_id", "cell", "period"):
            raise ContractVerificationError(
                f"Categóricas de modelo alteradas: {cat_features}"
            )
        if model_rel_path and expected_model_sha256:
            model_file = self.resolve(model_rel_path)
            if not model_file.exists():
                raise ContractVerificationError(f"Modelo serializado ausente: {model_rel_path}")
            actual_sha = self.sha256(model_rel_path)
            if actual_sha != expected_model_sha256:
                raise ContractVerificationError(
                    f"SHA-256 inválido en modelo {model_rel_path}"
                )
        return meta

    def _verify_parquet_artifact(
        self,
        name: str,
        spec_path: str,
        expected_sha: str,
        expected_shape: tuple[int, int],
        required_columns: tuple[str, ...],
    ) -> None:
        file_path = self.resolve(spec_path)
        if not file_path.exists():
            raise ContractVerificationError(f"[{name}] archivo Parquet ausente: {spec_path}")

        actual_sha = self.sha256(spec_path)
        if actual_sha != expected_sha:
            raise ContractVerificationError(
                f"[{name}] checksum SHA-256 inválido en {spec_path}: "
                f"esperado {expected_sha[:12]}…, actual {actual_sha[:12]}…"
            )

        try:
            import pyarrow.parquet as pq

            metadata = pq.read_metadata(file_path)
            schema_names = list(pq.read_schema(file_path).names)
        except Exception as exc:
            raise ContractVerificationError(
                f"[{name}] archivo Parquet corrupto o ilegible ({spec_path}): {exc}"
            ) from exc

        actual_shape = (metadata.num_rows, len(schema_names))
        if actual_shape != expected_shape:
            raise ContractVerificationError(
                f"[{name}] shape alterado en {spec_path}: "
                f"declarado {expected_shape}, físico {actual_shape}"
            )

        missing_cols = [col for col in required_columns if col not in schema_names]
        if missing_cols:
            raise ContractVerificationError(
                f"[{name}] esquema Parquet alterado en {spec_path}; "
                f"faltan columnas obligatorias: {missing_cols}"
            )

    def validate_release_manifest(self, manifest_rel_path: str) -> ReleaseManifest:
        """Valida `manifest.json` con Pydantic y comprueba hashes + esquemas físicos Parquet."""
        manifest_file = self.resolve(manifest_rel_path)
        if not manifest_file.exists():
            raise ContractVerificationError(f"manifest.json no existe en: {manifest_rel_path}")

        try:
            raw_payload = json.loads(manifest_file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ContractVerificationError(f"manifest.json corrupto o JSON inválido: {exc}") from exc

        try:
            manifest = ReleaseManifest.model_validate(raw_payload)
        except ValidationError as exc:
            first = exc.errors()[0]
            loc = ".".join(str(part) for part in first.get("loc", ()))
            raise ContractVerificationError(
                f"Contrato Pydantic rechazado en '{loc}': {first.get('msg')}"
            ) from exc

        for artifact_key, spec in manifest.artifacts.items():
            self._verify_parquet_artifact(
                name=artifact_key,
                spec_path=spec.path,
                expected_sha=spec.sha256,
                expected_shape=spec.shape,
                required_columns=spec.required_columns,
            )

        return manifest

    def activate_release(
        self, manifest_rel_path: str = DEFAULT_RELEASE_MANIFEST
    ) -> ReleaseActivationResult:
        """Promueve un nuevo release solo si pasa todas las validaciones; si falla, hace rollback."""
        with self._lock:
            previous = self._active_release
            candidate_id: str | None = None
            try:
                target = self.resolve(manifest_rel_path)
                if target.exists():
                    try:
                        candidate_id = json.loads(target.read_text(encoding="utf-8")).get("release_id")
                    except Exception:
                        candidate_id = None
                verified = self.validate_release_manifest(manifest_rel_path)
            except (ValueError, ContractVerificationError) as exc:
                reason = str(exc)
                self._last_rejection = RejectionRecord(
                    manifest_path=manifest_rel_path,
                    rejected_at=datetime.now(UTC).isoformat(timespec="seconds"),
                    reason=reason,
                    candidate_release_id=candidate_id,
                )
                if self._event_bus is not None:
                    self._event_bus.publish(
                        ModelRolledBack(
                            candidate_release_id=candidate_id,
                            active_release_id=previous.release_id if previous else None,
                            reason=reason,
                        )
                    )
                return ReleaseActivationResult(
                    promoted=False,
                    rolled_back=previous is not None,
                    active_release_id=previous.release_id if previous else None,
                    reason=reason,
                )

            self._active_release = verified
            self._active_manifest_path = manifest_rel_path
            if self._event_bus is not None:
                self._event_bus.publish(
                    ReleasePublished(
                        release_id=verified.release_id,
                        manifest_path=manifest_rel_path,
                        closing_block=verified.closing_block,
                    )
                )
            return ReleaseActivationResult(
                promoted=True,
                rolled_back=False,
                active_release_id=verified.release_id,
                reason=None,
            )

    def release_state(self) -> dict[str, Any]:
        """Estado actual de la publicación activa y registro del último rollback."""
        with self._lock:
            active = self._active_release
            return {
                "has_active_release": active is not None,
                "active_manifest_path": self._active_manifest_path,
                "active_release": active.model_dump(mode="json") if active else None,
                "last_rejection": self._last_rejection.as_dict() if self._last_rejection else None,
                "read_only": True,
            }

    def _targets_check(self) -> ArtifactCheck:
        path = self.EXPECTED["targets"]
        target = self.resolve(path)
        manifest_path = self.resolve("data/processed/manifest.json")
        if not target.exists() or not manifest_path.exists():
            return ArtifactCheck("targets", "missing", path, "targets.parquet o manifest.json ausente")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        declared = manifest.get("artifacts", {}).get("targets", {}).get("sha256")
        actual = self.sha256(path)
        if not declared:
            return ArtifactCheck("targets", "invalid", path, "manifest sin SHA-256", sha256=actual)
        status = "verified" if actual == declared else "invalid"
        reason = None if status == "verified" else "SHA-256 no coincide con el manifest"
        return ArtifactCheck("targets", status, path, reason, sha256=actual)

    def _manifest_check(self, name: str, path: str) -> ArtifactCheck:
        manifest_path = self.resolve(path)
        if not manifest_path.exists():
            return ArtifactCheck(name, "missing", path, "manifest.json ausente")
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return ArtifactCheck(name, "invalid", path, f"manifest ilegible: {exc}")
        tables = manifest.get("tables", {})
        for table_name, declared_shape in tables.items():
            if not isinstance(declared_shape, list):
                continue
            table_path = manifest_path.parent / f"{table_name}.parquet"
            if not table_path.exists():
                return ArtifactCheck(name, "missing", path, f"tabla ausente: {table_name}.parquet", declared_shape)
            try:
                import pyarrow.parquet as pq

                actual_shape = [pq.read_metadata(table_path).num_rows, pq.read_schema(table_path).names.__len__()]
            except Exception as exc:
                return ArtifactCheck(name, "invalid", path, f"no se pudo leer {table_name}: {exc}", declared_shape)
            if actual_shape != declared_shape:
                return ArtifactCheck(name, "invalid", path, f"shape incompatible en {table_name}", declared_shape, actual_shape)
        return ArtifactCheck(name, "verified", path)

    def report(self) -> ContractReport:
        if self._active_release is not None:
            checks = [
                ArtifactCheck(
                    name=key,
                    status="verified",
                    path=spec.path,
                    declared_shape=list(spec.shape),
                    actual_shape=list(spec.shape),
                    sha256=spec.sha256,
                )
                for key, spec in self._active_release.artifacts.items()
            ]
            return ContractReport(
                status="verified",
                artifacts=checks,
                model_meta=self._active_release.model.model_dump(mode="json"),
            )

        checks = [
            self._targets_check(),
            self._manifest_check("nb03b", self.EXPECTED["nb03b_manifest"]),
            self._manifest_check("nb05", self.EXPECTED["nb05_manifest"]),
            self._manifest_check("nb06", self.EXPECTED["nb06_impact/manifest.json"] if False else self.EXPECTED["nb06_manifest"]),
        ]
        meta = None
        meta_path = self.resolve(self.EXPECTED["model_meta"])
        if meta_path.exists():
            meta = self.read_json(self.EXPECTED["model_meta"])
            checks.append(ArtifactCheck("model_meta", "verified", self.EXPECTED["model_meta"]))
        else:
            checks.append(ArtifactCheck("model_meta", "missing", self.EXPECTED["model_meta"], "meta.json ausente"))
        statuses = {check.status for check in checks}
        status = "invalid" if "invalid" in statuses else "degraded" if "missing" in statuses else "verified"
        return ContractReport(status, checks, meta)

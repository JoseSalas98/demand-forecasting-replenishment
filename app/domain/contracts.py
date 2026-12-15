"""Contratos de dominio y modelos de validación Pydantic para artefactos DDR."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import PurePosixPath
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

SHA256_PATTERN = r"^[a-f0-9]{64}$"

CANONICAL_PARQUET_COLUMNS: dict[str, tuple[str, ...]] = {
    "targets": (
        "item_id",
        "cell",
        "abc_class",
        "xyz_class",
        "spend_train",
        "spend_share",
        "cv_train",
        "treatment",
    ),
    "forecasts": (
        "item_id",
        "block",
        "step",
        "units",
        "imputed",
        "units_1step",
        "units_chain",
        "units_snaive",
    ),
    "item_metrics": (
        "item_id",
        "form",
        "rmsse_units",
        "wape_units",
        "mae_units",
        "review",
    ),
    "metrics": (
        "nivel",
        "form",
        "segment",
        "n_items",
        "wrmsse",
        "wape",
    ),
    "curves": (
        "segment",
        "forecast",
        "z",
        "demand",
        "captured",
        "lost",
        "excess",
        "service",
    ),
    "readings": (
        "scenario",
        "segment",
        "exceso95_modelo",
        "exceso95_naive",
    ),
}


@dataclass(frozen=True)
class ArtifactCheck:
    name: str
    status: str
    path: str
    reason: str | None = None
    declared_shape: Any = None
    actual_shape: Any = None
    sha256: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "status": self.status,
            "path": self.path,
            "reason": self.reason,
            "declared_shape": self.declared_shape,
            "actual_shape": self.actual_shape,
            "sha256": self.sha256,
        }


@dataclass(frozen=True)
class ContractReport:
    status: str
    artifacts: list[ArtifactCheck] = field(default_factory=list)
    model_meta: dict[str, Any] | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "artifacts": [artifact.as_dict() for artifact in self.artifacts],
            "model_meta": self.model_meta,
            "read_only": True,
        }


class ParquetArtifactSpec(BaseModel):
    """Contrato estricto de un archivo Parquet publicado por el DAG."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    path: str = Field(min_length=9)
    sha256: str = Field(pattern=SHA256_PATTERN)
    shape: tuple[int, int]
    required_columns: tuple[str, ...] = Field(min_length=1)

    @field_validator("path")
    @classmethod
    def _validate_safe_parquet_path(cls, value: str) -> str:
        normalized = value.replace("\\", "/").strip()
        posix = PurePosixPath(normalized)
        if posix.is_absolute() or ".." in posix.parts:
            raise ValueError(f"Ruta de artefacto insegura o fuera del proyecto: {value}")
        if not normalized.endswith(".parquet"):
            raise ValueError(f"El artefacto debe ser un archivo .parquet: {value}")
        return normalized

    @field_validator("shape")
    @classmethod
    def _validate_positive_shape(cls, value: tuple[int, int]) -> tuple[int, int]:
        rows, cols = value
        if rows <= 0 or cols <= 0:
            raise ValueError(f"Shape inválido {value}: filas y columnas deben ser > 0")
        return value

    @model_validator(mode="after")
    def _check_cols_cover_required(self) -> ParquetArtifactSpec:
        if len(set(self.required_columns)) != len(self.required_columns):
            raise ValueError("required_columns no debe contener columnas duplicadas")
        if self.shape[1] < len(self.required_columns):
            raise ValueError(
                f"shape[1]={self.shape[1]} es menor que required_columns ({len(self.required_columns)})"
            )
        return self


class ModelContractSpec(BaseModel):
    """Metadatos obligatorios de la versión del modelo CatBoost global."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    model_version: str = Field(min_length=2)
    algorithm: Literal["catboost"]
    target: Literal["ratio"]
    model_path: str = Field(min_length=5)
    model_sha256: str = Field(pattern=SHA256_PATTERN)
    features_count: Literal[33]
    cat_features: tuple[str, str, str]
    seed: int = 42
    trained_at: datetime

    @field_validator("cat_features")
    @classmethod
    def _validate_cat_features(cls, value: tuple[str, str, str]) -> tuple[str, str, str]:
        expected = ("item_id", "cell", "period")
        if value != expected:
            raise ValueError(f"cat_features debe ser exactamente {expected}, recibido {value}")
        return value


class WrmsseMetricsSpec(BaseModel):
    """Métricas WRMSSE de calidad que certifican que el modelo supera al baseline."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    one_step: float = Field(gt=0.0, lt=2.0)
    chained: float | None = Field(default=None, gt=0.0, lt=3.0)
    seasonal_naive: float = Field(gt=0.0, lt=3.0)

    @model_validator(mode="after")
    def _beats_seasonal_naive(self) -> WrmsseMetricsSpec:
        if self.one_step >= self.seasonal_naive:
            raise ValueError(
                f"Calidad rechazada: WRMSSE one_step ({self.one_step}) no mejora a "
                f"seasonal_naive ({self.seasonal_naive})"
            )
        return self


class ReleaseMetricsSpec(BaseModel):
    """Resumen de evaluación y negocio exigido para aceptar una publicación."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    accepted: Literal[True]
    items_evaluated: int = Field(gt=0)
    review_items: int = Field(ge=0)
    service_level_target: float = Field(gt=0.5, lt=1.0)
    excess_reduction_usd: float
    wape_one_step: float = Field(ge=0.0, le=1.0)
    wrmsse: WrmsseMetricsSpec

    @model_validator(mode="after")
    def _review_within_evaluated(self) -> ReleaseMetricsSpec:
        if self.review_items > self.items_evaluated:
            raise ValueError("review_items no puede superar items_evaluated")
        return self


class ReleaseManifest(BaseModel):
    """Contrato maestro `manifest.json` firmado con SHA-256 (Paso 4 del DAG)."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal["1.0"]
    release_id: str = Field(min_length=3)
    cutoff_date: date
    closing_day: int = Field(ge=1)
    closing_block: int = Field(ge=1)
    generated_at: datetime
    model: ModelContractSpec
    metrics: ReleaseMetricsSpec
    artifacts: dict[str, ParquetArtifactSpec]

    @field_validator("artifacts")
    @classmethod
    def _validate_canonical_artifacts(
        cls, artifacts: dict[str, ParquetArtifactSpec]
    ) -> dict[str, ParquetArtifactSpec]:
        missing_tables = set(CANONICAL_PARQUET_COLUMNS) - set(artifacts)
        if missing_tables:
            ordered = ", ".join(sorted(missing_tables))
            raise ValueError(f"Faltan artefactos obligatorios en manifest.json: {ordered}")
        for table_key, required_cols in CANONICAL_PARQUET_COLUMNS.items():
            declared = set(artifacts[table_key].required_columns)
            missing_cols = [col for col in required_cols if col not in declared]
            if missing_cols:
                raise ValueError(
                    f"El contrato de '{table_key}' omite columnas obligatorias: {missing_cols}"
                )
        return artifacts


@dataclass(frozen=True)
class RejectionRecord:
    """Auditoría del último intento fallido que disparó rollback automático."""

    manifest_path: str
    rejected_at: str
    reason: str
    candidate_release_id: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "manifest_path": self.manifest_path,
            "rejected_at": self.rejected_at,
            "reason": self.reason,
            "candidate_release_id": self.candidate_release_id,
        }


@dataclass(frozen=True)
class ReleaseActivationResult:
    """Resultado de intentar promover un nuevo manifest.json en caliente."""

    promoted: bool
    rolled_back: bool
    active_release_id: str | None
    reason: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "promoted": self.promoted,
            "rolled_back": self.rolled_back,
            "active_release_id": self.active_release_id,
            "reason": self.reason,
        }

"""Eventos de dominio inmutables del monolito modular DDR."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4


def _now_iso() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


@dataclass(frozen=True)
class DomainEvent:
    """Clase base para los eventos de dominio trazables del sistema."""

    event_id: str = field(default_factory=lambda: str(uuid4()))
    occurred_at: str = field(default_factory=_now_iso)

    @property
    def event_type(self) -> str:
        return self.__class__.__name__

    def to_dict(self) -> dict[str, Any]:
        payload = asdict(self)
        payload["event_type"] = self.event_type
        return payload


@dataclass(frozen=True)
class InferenceRequested(DomainEvent):
    job_id: str = ""
    idempotency_key: str = ""
    closing_block: int = 65
    model_version: str = "nb04_catboost_v1"


@dataclass(frozen=True)
class InferenceCompleted(DomainEvent):
    job_id: str = ""
    idempotency_key: str = ""
    release_id: str = ""
    items_processed: int = 0
    wrmsse_one_step: float = 0.0


@dataclass(frozen=True)
class InferenceFailed(DomainEvent):
    job_id: str = ""
    idempotency_key: str = ""
    reason: str = ""


@dataclass(frozen=True)
class ReleasePublished(DomainEvent):
    release_id: str = ""
    manifest_path: str = ""
    closing_block: int = 65


@dataclass(frozen=True)
class ModelRolledBack(DomainEvent):
    candidate_release_id: str | None = None
    active_release_id: str | None = None
    reason: str = ""

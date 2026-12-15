from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from app.domain.operations import OperationsService
from app.infrastructure.artifacts import ArtifactRegistry


class ReloadReleaseRequest(BaseModel):
    """Solicitud para validar y promover un nuevo manifest.json con rollback automático."""

    model_config = ConfigDict(extra="forbid")

    manifest_path: str = Field(default=ArtifactRegistry.DEFAULT_RELEASE_MANIFEST, min_length=5)


def create_app(project_root: Path | str | None = None) -> FastAPI:
    root = Path(project_root or Path(__file__).resolve().parents[1])
    registry = ArtifactRegistry(root)
    operations = OperationsService(registry)
    app = FastAPI(title="DDR Control Tower API", version="0.1.0")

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

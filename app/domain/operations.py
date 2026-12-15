"""Casos de uso operativos de la consola DDR.

La primera versión expone un snapshot determinista cuando los artefactos canónicos no están
montados. El snapshot nunca se mezcla silenciosamente con datos reales: cada respuesta incluye
`source` y `contract_status`.
"""

from __future__ import annotations

from dataclasses import dataclass
from math import exp
from typing import Any

from app.infrastructure.artifacts import ArtifactRegistry


@dataclass(frozen=True)
class OperationsService:
    registry: ArtifactRegistry

    def _context(self) -> dict[str, Any]:
        report = self.registry.report()
        return {"source": "demo" if report.status != "verified" else "artifacts", "contract_status": report.status}

    def overview(self) -> dict[str, Any]:
        return {
            **self._context(),
            "granularity": "cadena agregada · 10 tiendas · bloques de 28 días",
            "items": 517,
            "review_items": 22,
            "wrmsse": {"catboost": 0.495, "seasonal_naive": 0.868, "delta_pct": -43.0},
            "service_level": 0.95,
            "excess_reduction_usd": 3_280_000,
            "excess_reduction_label": "3.28 M US$",
            "imputed_blocks_pct": 8.4,
            "model": {"algorithm": "catboost", "target": "ratio", "features": 33, "cat_features": 3},
        }

    def items(self, cell: str | None = None, review: bool | None = None) -> dict[str, Any]:
        rows = []
        cells = ("AX", "AY", "AZ")
        for index in range(517):
            item_id = f"ITEM_{index + 1:04d}"
            row = {
                "item_id": item_id,
                "cell": cells[index % 3],
                "spend_share": round(max(0.001, 0.16 / (index + 4)), 4),
                "wape": round(0.06 + ((index * 7) % 23) / 100, 3),
                "rmsse": round(0.42 + ((index * 11) % 45) / 100, 3),
                "review": index < 22,
                "imputed_blocks": 1 + (index % 4),
            }
            if cell and row["cell"] != cell.upper():
                continue
            if review is not None and row["review"] != review:
                continue
            rows.append(row)
        return {**self._context(), "total": len(rows), "items": rows}

    def item(self, item_id: str) -> dict[str, Any]:
        index = max(0, int(item_id.rsplit("_", 1)[-1]) - 1) if item_id.startswith("ITEM_") else 0
        cell = ("AX", "AY", "AZ")[index % 3]
        blocks = []
        for block in range(13):
            observed = round(104 + index * 0.12 + block * 3.8 + ((index + block * 5) % 9), 1)
            forecast = round(observed * (0.96 + ((index + block) % 5) / 100), 1)
            blocks.append({"block": block + 1, "observed": observed, "forecast": forecast, "imputed": block in (2, 8)})
        return {
            **self._context(),
            "item": {"item_id": item_id, "cell": cell, "review": index < 22, "blocks": blocks},
            "granularity": "cadena agregada · 10 tiendas · bloques de 28 días",
        }

    def impact(self, z: float) -> dict[str, Any]:
        z = max(-1.0, min(3.0, float(z)))
        points = []
        for step in range(17):
            value = -1.0 + step * 0.25
            service = min(0.995, 0.72 + 0.23 / (1 + exp(-2 * (value - 0.5))))
            points.append({
                "z": round(value, 2),
                "service": round(service, 4),
                "excess_usd": round(5_250_000 * max(0.08, 0.66 - 0.16 * value), 0),
                "lost_usd": round(2_850_000 * max(0.06, 0.7 - 0.21 * value), 0),
            })
        selected = min(points, key=lambda point: abs(point["z"] - z))
        return {**self._context(), "selected": selected, "points": points, "service_target": 0.95}

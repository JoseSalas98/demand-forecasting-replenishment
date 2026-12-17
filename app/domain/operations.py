"""Casos de uso operativos de la consola DDR respaldados por DuckDB + fallback demo."""

from __future__ import annotations

from dataclasses import dataclass
from math import exp
from typing import Any

from app.infrastructure.analytics_db import AnalyticsDatabase
from app.infrastructure.artifacts import ArtifactRegistry


@dataclass(frozen=True)
class OperationsService:
    registry: ArtifactRegistry
    db: AnalyticsDatabase | None = None

    def _context(self) -> dict[str, Any]:
        report = self.registry.report()
        return {
            "source": "demo" if report.status != "verified" else "artifacts",
            "contract_status": report.status,
        }

    def overview(self) -> dict[str, Any]:
        release = self.registry.active_release
        if release is not None:
            return {
                **self._context(),
                "granularity": "cadena agregada · 10 tiendas · bloques de 28 días",
                "items": release.metrics.items_evaluated,
                "review_items": release.metrics.review_items,
                "wrmsse": {
                    "catboost": release.metrics.wrmsse.one_step,
                    "seasonal_naive": release.metrics.wrmsse.seasonal_naive,
                    "delta_pct": round(
                        (
                            (release.metrics.wrmsse.one_step - release.metrics.wrmsse.seasonal_naive)
                            / release.metrics.wrmsse.seasonal_naive
                        )
                        * 100,
                        1,
                    ),
                },
                "service_level": release.metrics.service_level_target,
                "excess_reduction_usd": release.metrics.excess_reduction_usd,
                "excess_reduction_label": f"{release.metrics.excess_reduction_usd / 1_000_000:.2f} M US$",
                "imputed_blocks_pct": 8.4,
                "model": {
                    "algorithm": release.model.algorithm,
                    "target": release.model.target,
                    "features": release.model.features_count,
                    "cat_features": len(release.model.cat_features),
                },
            }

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
        release = self.registry.active_release
        if release is not None and self.db is not None:
            targets_path = self.registry.resolve(release.artifacts["targets"].path).as_posix()
            metrics_path = self.registry.resolve(release.artifacts["item_metrics"].path).as_posix()
            sql = """
                SELECT t.item_id, t.cell, t.spend_share, m.wape_units AS wape,
                       m.rmsse_units AS rmsse, m.review, 1 AS imputed_blocks
                FROM read_parquet(?) AS t
                JOIN read_parquet(?) AS m ON t.item_id = m.item_id
                WHERE 1=1
            """
            params: list[Any] = [targets_path, metrics_path]
            if cell:
                sql += " AND UPPER(t.cell) = UPPER(?)"
                params.append(cell)
            if review is not None:
                sql += " AND m.review = ?"
                params.append(review)
            sql += " ORDER BY m.wape_units DESC"
            rows = self.db.query_parquet(sql, params)
            return {**self._context(), "total": len(rows), "items": rows}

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
        release = self.registry.active_release
        if release is not None and self.db is not None:
            forecasts_path = self.registry.resolve(release.artifacts["forecasts"].path).as_posix()
            targets_path = self.registry.resolve(release.artifacts["targets"].path).as_posix()
            metrics_path = self.registry.resolve(release.artifacts["item_metrics"].path).as_posix()
            blocks = self.db.query_parquet(
                """
                SELECT block, units AS observed, units_1step AS forecast, imputed
                FROM read_parquet(?)
                WHERE item_id = ?
                ORDER BY block
                """,
                [forecasts_path, item_id],
            )
            meta = self.db.query_parquet(
                """
                SELECT t.cell, m.review
                FROM read_parquet(?) AS t
                JOIN read_parquet(?) AS m ON t.item_id = m.item_id
                WHERE t.item_id = ?
                LIMIT 1
                """,
                [targets_path, metrics_path, item_id],
            )
            if meta:
                return {
                    **self._context(),
                    "item": {
                        "item_id": item_id,
                        "cell": meta[0]["cell"],
                        "review": bool(meta[0]["review"]),
                        "blocks": blocks,
                    },
                    "granularity": "cadena agregada · 10 tiendas · bloques de 28 días",
                }

        index = max(0, int(item_id.rsplit("_", 1)[-1]) - 1) if item_id.startswith("ITEM_") else 0
        cell = ("AX", "AY", "AZ")[index % 3]
        blocks = []
        for block in range(13):
            observed = round(104 + index * 0.12 + block * 3.8 + ((index + block * 5) % 9), 1)
            forecast = round(observed * (0.96 + ((index + block) % 5) / 100), 1)
            blocks.append(
                {"block": block + 1, "observed": observed, "forecast": forecast, "imputed": block in (2, 8)}
            )
        return {
            **self._context(),
            "item": {"item_id": item_id, "cell": cell, "review": index < 22, "blocks": blocks},
            "granularity": "cadena agregada · 10 tiendas · bloques de 28 días",
        }

    def impact(self, z: float) -> dict[str, Any]:
        z = max(-1.0, min(3.0, float(z)))
        release = self.registry.active_release
        if release is not None and self.db is not None:
            curves_path = self.registry.resolve(release.artifacts["curves"].path).as_posix()
            rows = self.db.query_parquet(
                """
                SELECT z, service, excess AS excess_usd, lost AS lost_usd
                FROM read_parquet(?)
                WHERE segment = 'total'
                ORDER BY z
                """,
                [curves_path],
            )
            if rows:
                selected = min(rows, key=lambda point: abs(point["z"] - z))
                return {
                    **self._context(),
                    "selected": selected,
                    "points": rows,
                    "service_target": release.metrics.service_level_target,
                }

        points = []
        for step in range(17):
            value = -1.0 + step * 0.25
            service = min(0.995, 0.72 + 0.23 / (1 + exp(-2 * (value - 0.5))))
            points.append(
                {
                    "z": round(value, 2),
                    "service": round(service, 4),
                    "excess_usd": round(5_250_000 * max(0.08, 0.66 - 0.16 * value), 0),
                    "lost_usd": round(2_850_000 * max(0.06, 0.7 - 0.21 * value), 0),
                }
            )
        selected = min(points, key=lambda point: abs(point["z"] - z))
        return {**self._context(), "selected": selected, "points": points, "service_target": 0.95}

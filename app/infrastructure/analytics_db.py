"""Motor analítico embebido DuckDB: consultas Parquet, corridas idempotentes y eventos."""

from __future__ import annotations

from datetime import UTC, datetime
import json
from pathlib import Path
from threading import RLock
from typing import Any

import duckdb


def _utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


class AnalyticsDatabase:
    """Encapsula DuckDB para consultas analíticas sobre Parquet y control de idempotencia."""

    def __init__(self, db_path: Path | str = ":memory:"):
        self.db_path = str(db_path)
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = RLock()
        self._conn = duckdb.connect(self.db_path)
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS inference_runs (
                    job_id VARCHAR PRIMARY KEY,
                    idempotency_key VARCHAR UNIQUE NOT NULL,
                    closing_block INTEGER NOT NULL,
                    model_version VARCHAR NOT NULL,
                    status VARCHAR NOT NULL,
                    release_id VARCHAR,
                    items_processed INTEGER DEFAULT 0,
                    wrmsse_one_step DOUBLE,
                    error_message VARCHAR,
                    created_at VARCHAR NOT NULL,
                    updated_at VARCHAR NOT NULL
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS domain_events (
                    event_id VARCHAR PRIMARY KEY,
                    event_type VARCHAR NOT NULL,
                    occurred_at VARCHAR NOT NULL,
                    payload_json VARCHAR NOT NULL
                );
                """
            )

    def record_event(self, event_id: str, event_type: str, occurred_at: str, payload: dict[str, Any]) -> None:
        with self._lock:
            self._conn.execute(
                """
                INSERT OR IGNORE INTO domain_events (event_id, event_type, occurred_at, payload_json)
                VALUES (?, ?, ?, ?);
                """,
                [event_id, event_type, occurred_at, json.dumps(payload, ensure_ascii=False)],
            )

    def list_events(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT event_id, event_type, occurred_at, payload_json
                FROM domain_events
                ORDER BY occurred_at DESC
                LIMIT ?;
                """,
                [limit],
            ).fetchall()
        return [
            {
                "event_id": r[0],
                "event_type": r[1],
                "occurred_at": r[2],
                "payload": json.loads(r[3]),
            }
            for r in rows
        ]

    def get_run_by_idempotency_key(self, idempotency_key: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT job_id, idempotency_key, closing_block, model_version, status,
                       release_id, items_processed, wrmsse_one_step, error_message,
                       created_at, updated_at
                FROM inference_runs
                WHERE idempotency_key = ?;
                """,
                [idempotency_key],
            ).fetchone()
        return self._row_to_run(row) if row else None

    def get_run(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT job_id, idempotency_key, closing_block, model_version, status,
                       release_id, items_processed, wrmsse_one_step, error_message,
                       created_at, updated_at
                FROM inference_runs
                WHERE job_id = ?;
                """,
                [job_id],
            ).fetchone()
        return self._row_to_run(row) if row else None

    def list_runs(self, limit: int = 25) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT job_id, idempotency_key, closing_block, model_version, status,
                       release_id, items_processed, wrmsse_one_step, error_message,
                       created_at, updated_at
                FROM inference_runs
                ORDER BY created_at DESC
                LIMIT ?;
                """,
                [limit],
            ).fetchall()
        return [self._row_to_run(r) for r in rows]

    def register_run(
        self,
        job_id: str,
        idempotency_key: str,
        closing_block: int,
        model_version: str,
        status: str = "queued",
    ) -> tuple[dict[str, Any], bool]:
        """Inserta una corrida si la llave no existe; si ya existe, retorna (run, True)."""
        with self._lock:
            existing = self.get_run_by_idempotency_key(idempotency_key)
            if existing is not None:
                return existing, True
            now = _utc_now()
            self._conn.execute(
                """
                INSERT INTO inference_runs (
                    job_id, idempotency_key, closing_block, model_version,
                    status, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?);
                """,
                [job_id, idempotency_key, closing_block, model_version, status, now, now],
            )
            created = self.get_run(job_id)
            assert created is not None
            return created, False

    def update_run_status(
        self,
        job_id: str,
        status: str,
        release_id: str | None = None,
        items_processed: int | None = None,
        wrmsse_one_step: float | None = None,
        error_message: str | None = None,
    ) -> dict[str, Any]:
        with self._lock:
            now = _utc_now()
            self._conn.execute(
                """
                UPDATE inference_runs
                SET status = ?,
                    release_id = COALESCE(?, release_id),
                    items_processed = COALESCE(?, items_processed),
                    wrmsse_one_step = COALESCE(?, wrmsse_one_step),
                    error_message = ?,
                    updated_at = ?
                WHERE job_id = ?;
                """,
                [status, release_id, items_processed, wrmsse_one_step, error_message, now, job_id],
            )
            updated = self.get_run(job_id)
            assert updated is not None
            return updated

    def query_parquet(self, sql: str, params: list[Any] | None = None) -> list[dict[str, Any]]:
        """Ejecuta una consulta DuckDB de solo lectura directa sobre archivos Parquet."""
        with self._lock:
            cursor = self._conn.execute(sql, params or [])
            cols = [desc[0] for desc in cursor.description]
            return [dict(zip(cols, row)) for row in cursor.fetchall()]

    @staticmethod
    def _row_to_run(row: tuple[Any, ...]) -> dict[str, Any]:
        return {
            "job_id": row[0],
            "idempotency_key": row[1],
            "closing_block": row[2],
            "model_version": row[3],
            "status": row[4],
            "release_id": row[5],
            "items_processed": row[6],
            "wrmsse_one_step": row[7],
            "error_message": row[8],
            "created_at": row[9],
            "updated_at": row[10],
        }

    def close(self) -> None:
        with self._lock:
            self._conn.close()

"""Bus de eventos de dominio en proceso con persistencia auditable en DuckDB."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable
from threading import RLock

from app.domain.events import DomainEvent
from app.infrastructure.analytics_db import AnalyticsDatabase

EventHandler = Callable[[DomainEvent], None]


class InProcessEventBus:
    """Despacha eventos de dominio hacia handlers suscritos y registra bitácora."""

    def __init__(self, db: AnalyticsDatabase | None = None):
        self._db = db
        self._lock = RLock()
        self._subscribers: dict[str, list[EventHandler]] = defaultdict(list)

    def subscribe(self, event_type: type[DomainEvent], handler: EventHandler) -> None:
        with self._lock:
            self._subscribers[event_type.__name__].append(handler)

    def publish(self, event: DomainEvent) -> None:
        if self._db is not None:
            self._db.record_event(
                event_id=event.event_id,
                event_type=event.event_type,
                occurred_at=event.occurred_at,
                payload=event.to_dict(),
            )
        with self._lock:
            handlers = list(self._subscribers.get(event.event_type, []))
        for handler in handlers:
            handler(event)

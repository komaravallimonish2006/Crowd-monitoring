"""SQLite database setup, session helper, and default zone seeding."""

from __future__ import annotations

import json
from contextlib import contextmanager
from typing import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import DB_PATH, ensure_data_dirs

ensure_data_dirs()

DATABASE_URL = f"sqlite:///{DB_PATH.as_posix()}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    future=True,
)


@event.listens_for(engine, "connect")
def _set_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.execute("PRAGMA foreign_keys=ON;")
    cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """SQLAlchemy declarative base."""


def get_db() -> Iterator[Session]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def session_scope() -> Iterator[Session]:
    """Context manager for background threads writing to SQLite."""
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def init_db() -> None:
    """Create tables and seed initial zones if empty."""
    from app.db.models import Zone  # noqa: WPS433

    Base.metadata.create_all(bind=engine)
    with session_scope() as db:
        if db.query(Zone).count() == 0:
            defaults = [
                Zone(
                    name="Entry Gate A",
                    points_json=json.dumps([[0.05, 0.25], [0.46, 0.25], [0.46, 0.90], [0.05, 0.90]]),
                    color="#38bdf8",
                    warning_threshold=8,
                    critical_threshold=14,
                    enabled=True,
                ),
                Zone(
                    name="Main Corridor",
                    points_json=json.dumps([[0.52, 0.20], [0.95, 0.20], [0.95, 0.90], [0.52, 0.90]]),
                    color="#a855f7",
                    warning_threshold=10,
                    critical_threshold=18,
                    enabled=True,
                ),
            ]
            db.add_all(defaults)

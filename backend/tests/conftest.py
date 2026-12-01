"""Pytest fixtures providing isolated temporary SQLite database and settings."""

from __future__ import annotations

import sys
from pathlib import Path
import pytest

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    """Redirect settings and database writes into tmp_path per test module/case."""
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    import app.config as cfg
    import app.db.database as db_mod

    data_dir = tmp_path / "data"
    uploads = data_dir / "uploads"
    snapshots = data_dir / "snapshots"
    for folder in (data_dir, uploads, snapshots):
        folder.mkdir(parents=True, exist_ok=True)

    monkeypatch.setattr(cfg, "DATA_DIR", data_dir)
    monkeypatch.setattr(cfg, "UPLOADS_DIR", uploads)
    monkeypatch.setattr(cfg, "SNAPSHOTS_DIR", snapshots)
    monkeypatch.setattr(cfg, "SETTINGS_FILE", data_dir / "settings.json")
    monkeypatch.setattr(cfg.settings_store, "_path", data_dir / "settings.json")
    cfg.settings_store.update(cfg.RuntimeSettings().model_dump())

    test_db_path = data_dir / "test_crowdguard.db"
    test_engine = create_engine(
        f"sqlite:///{test_db_path.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)
    monkeypatch.setattr(db_mod, "DB_PATH", test_db_path)
    monkeypatch.setattr(db_mod, "engine", test_engine)
    monkeypatch.setattr(db_mod, "SessionLocal", TestSessionLocal)

    import app.services.video_pipeline as vp_mod
    monkeypatch.setattr(vp_mod, "SNAPSHOTS_DIR", snapshots)
    import app.api.routes_streams as rs_mod
    monkeypatch.setattr(rs_mod, "UPLOADS_DIR", uploads)
    import app.main as main_mod
    monkeypatch.setattr(main_mod, "SNAPSHOTS_DIR", snapshots)

    db_mod.init_db()
    yield
    vp_mod.video_pipeline.stop()
    test_engine.dispose()

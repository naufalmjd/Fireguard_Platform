from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

cfg = settings()
if cfg.is_sqlite:
    engine = create_engine(cfg.database_url, connect_args={"check_same_thread": False, "timeout": 30})

    @event.listens_for(engine, "connect")
    def _pragma(conn, _):
        for p in ("journal_mode=WAL", "synchronous=NORMAL", "foreign_keys=ON", "cache_size=-64000"):
            conn.execute(f"PRAGMA {p}")
else:
    # prepare_threshold=None keeps psycopg compatible with the Supabase transaction pooler.
    engine = create_engine(cfg.database_url, pool_size=5, max_overflow=5, pool_pre_ping=True, pool_recycle=1800,
                           connect_args={"prepare_threshold": None, "connect_timeout": 10})

SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    with SessionLocal() as db:
        yield db

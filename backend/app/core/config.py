"""Application settings. Every secret comes from environment variables or backend/.env."""
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND / ".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "production"] = "development"
    database_url: str = f"sqlite:///{(BACKEND / 'storage' / 'fireguard.db').as_posix()}"
    artifacts_dir: Path = BACKEND / "artifacts"
    storage_dir: Path = BACKEND / "storage"
    static_dir: Path = BACKEND.parent / "frontend" / "dist"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # local: accounts live in the users table. supabase: tokens issued by Supabase Auth.
    auth_mode: Literal["local", "supabase"] = "local"
    secret_key: str = ""
    admin_email: str = "admin@fireguard.local"
    admin_password: str = ""
    token_hours: int = 12

    # Both are off for now. Set them to true in backend/.env to bring the features back.
    accounts_enabled: bool = False           # sign-in, model runs, administration
    downloads_enabled: bool = False          # hotspot export, reports, diagram files

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""      # server only, used for Storage uploads
    supabase_reports_bucket: str = "reports"

    firms_map_key: str = ""
    ingest_interval_minutes: int = 60        # 0 turns the scheduler off
    hotspot_retention_days: int = 30
    source_check_minutes: int = 10

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, v: str) -> str:
        for old in ("postgres://", "postgresql://"):
            if v.startswith(old):
                return "postgresql+psycopg://" + v[len(old):]
        return v

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def database_label(self) -> str:
        if self.is_sqlite:
            return "SQLite (local)"
        return "Supabase PostgreSQL" if "supabase." in self.database_url else "PostgreSQL"


@lru_cache
def settings() -> Settings:
    s = Settings()
    s.storage_dir.mkdir(parents=True, exist_ok=True)
    if s.environment == "production":
        if s.auth_mode == "local" and len(s.secret_key) < 32:
            raise RuntimeError("SECRET_KEY must have at least 32 characters in production.")
        if s.is_sqlite:
            raise RuntimeError("Production needs DATABASE_URL pointing to PostgreSQL.")
    return s

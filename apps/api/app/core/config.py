from __future__ import annotations

import os
import re
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


def _load_env_md_fallback() -> None:
    """For local dev convenience only: load missing env vars from local .env.md if present (never logged)."""
    root = Path(__file__).resolve().parents[4]
    env_file = root / ".env"
    if env_file.exists():
        return
    env_md = root / ".env.md"
    if not env_md.exists():
        return
    for line in env_md.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^([A-Z0-9_]+)=(.+)$", line.strip())
        if m and m.group(1) not in os.environ:
            os.environ[m.group(1)] = m.group(2).strip()


_load_env_md_fallback()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    api_port: int = 8000
    cors_origins: str = "http://127.0.0.1:3001,http://localhost:3001"

    database_url: str = ""
    direct_url: str = ""

    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""
    supabase_jwks_url: str = ""

    tmdb_api: str = ""
    tmdb_api_read: str = ""
    gemini_api: str = ""

    gemini_embed_model: str = "gemini-embedding-2"
    gemini_embed_dims: int = 768
    gemini_fast_model: str = "gemini-3.5-flash-lite"
    gemini_main_model: str = "gemini-helium"
    gemini_escalate_model: str = "gemini-4-neon"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def sqlalchemy_database_url(self) -> str:
        raw = self.database_url or self.direct_url
        if not raw:
            return ""
        clean = raw.replace("?pgbouncer=true", "").replace("&pgbouncer=true", "")
        if clean.startswith("postgresql://"):
            return clean.replace("postgresql://", "postgresql+psycopg://", 1)
        return clean

    @property
    def sqlalchemy_direct_url(self) -> str:
        raw = self.direct_url or self.database_url
        if not raw:
            return ""
        clean = raw.replace("?pgbouncer=true", "").replace("&pgbouncer=true", "")
        if clean.startswith("postgresql://"):
            return clean.replace("postgresql://", "postgresql+psycopg://", 1)
        return clean


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()

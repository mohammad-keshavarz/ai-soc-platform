"""Application configuration.

All values can be overridden with environment variables or a project-root ``.env``
file. No secret is ever hard-coded here.
"""
from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = PROJECT_ROOT / "data"
LOGS_DIR = PROJECT_ROOT / "logs"
REPORTS_DIR = PROJECT_ROOT / "reports"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- identity -------------------------------------------------------
    app_name: str = "AI SOC Platform"
    app_version: str = "0.1.0"
    environment: Literal["development", "test", "production"] = "development"
    api_prefix: str = "/api/v1"
    debug: bool = False

    # --- database -------------------------------------------------------
    # SQLite is the zero-setup default; set DATABASE_URL to PostgreSQL for
    # production. The schema is dialect-portable.
    database_url: str = f"sqlite:///{DATA_DIR / 'ai_soc.db'}"
    database_echo: bool = False

    # --- security -------------------------------------------------------
    secret_key: str = Field(default_factory=lambda: secrets.token_urlsafe(48))
    access_token_ttl_minutes: int = 30
    refresh_token_ttl_days: int = 7
    jwt_algorithm: str = "HS256"
    password_min_length: int = 10

    # --- bootstrap admin -------------------------------------------------
    # Only used by the seed script when the user table is empty.
    bootstrap_admin_email: str = "admin@ai-soc.local"
    bootstrap_admin_password: str = "ChangeMe-Admin-2026"
    bootstrap_admin_name: str = "Platform Administrator"

    # --- http -----------------------------------------------------------
    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
    ]
    rate_limit_per_minute: int = 240
    login_rate_limit_per_minute: int = 10

    # --- AI provider ----------------------------------------------------
    ai_provider: Literal["rules", "openai"] = "rules"
    ai_base_url: str = "https://api.openai.com/v1"
    ai_api_key: str = ""
    ai_model: str = "gpt-4o-mini"
    ai_timeout_seconds: int = 45
    ai_max_output_tokens: int = 900
    ai_allow_external_data: bool = False

    # --- data retention -------------------------------------------------
    event_retention_days: int = 90
    audit_retention_days: int = 365

    # --- feature flags --------------------------------------------------
    enable_demo_data: bool = False

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    def ensure_dirs(self) -> None:
        for directory in (DATA_DIR, LOGS_DIR, REPORTS_DIR):
            directory.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_dirs()
    return settings


settings = get_settings()

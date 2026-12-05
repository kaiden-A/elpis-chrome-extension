from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

SERVER_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Runtime configuration. Values come from server/.env first."""

    model_config = SettingsConfigDict(
        env_file=SERVER_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Elpis Copilot API"
    app_version: str = "0.1.0"
    auth_mode: Literal["token", "zitadel"] = "token"

    # Local auth.
    extension_token: str = ""

    # Hosted sessions.
    app_secret: str = ""
    auth_session_days: int = 30

    # Elpis / LibreChat.
    elpis_url: str = Field(
        default="",
        validation_alias=AliasChoices("ELPIS_URL", "ELPIS_BASE_URL"),
    )
    elpis_agent_id: str = ""
    elpis_agent_api_key: str = ""
    elpis_timeout_seconds: float = 120.0

    # A2UI.
    catalog_id: str = "https://elpis.app/a2ui/catalog/v1"
    catalog_path: str = "catalogs/elpis.catalog.json"

    # CORS. Empty means accept any chrome-extension://<id> origin in dev.
    cors_origins: str = ""

    # Request limits.
    max_message_chars: int = 8000
    max_history_messages: int = 20
    max_history_chars: int = 32_000
    max_page_chars: int = 24_000
    max_output_tokens: int = 4096
    requests_per_minute: int = 20
    max_concurrent_streams: int = 2

    # Zitadel, used by the hosted auth phase.
    zitadel_issuer: str = Field(
        default="",
        validation_alias=AliasChoices("ZITADEL_ISSUER", "ZITADEL_BASE_URL"),
    )
    zitadel_client_id: str = ""
    zitadel_redirect_uri: str = ""
    database_url: str = ""

    @property
    def elpis_base_url(self) -> str:
        """The OpenAI-compatible agents base, with a single /api/agents/v1 suffix."""
        url = self.elpis_url.strip().rstrip("/")
        if not url:
            return ""
        if not url.endswith("/api/agents/v1"):
            url = f"{url}/api/agents/v1"
        return url

    @property
    def elpis_configured(self) -> bool:
        return bool(self.elpis_base_url and self.elpis_agent_id and self.elpis_agent_api_key)

    @property
    def zitadel_configured(self) -> bool:
        return bool(
            self.zitadel_issuer
            and self.zitadel_client_id
            and len(self.app_secret) >= 32
        )

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def catalog_file(self) -> Path:
        path = Path(self.catalog_path)
        return path if path.is_absolute() else SERVER_DIR / path


@lru_cache
def get_settings() -> Settings:
    return Settings()

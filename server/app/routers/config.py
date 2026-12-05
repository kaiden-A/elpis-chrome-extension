from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from ..config import Settings, get_settings
from ..schemas import PublicConfig

router = APIRouter(tags=["config"])


@router.get("/v1/config", response_model=PublicConfig)
def public_config(settings: Annotated[Settings, Depends(get_settings)]) -> PublicConfig:
    zitadel = None
    if settings.auth_mode == "zitadel":
        zitadel = {
            "issuer": settings.zitadel_issuer,
            "clientId": settings.zitadel_client_id,
        }
        if settings.zitadel_redirect_uri:
            zitadel["redirectUri"] = settings.zitadel_redirect_uri
    return PublicConfig(
        authMode=settings.auth_mode,
        catalogId=settings.catalog_id,
        appVersion=settings.app_version,
        limits={
            "maxMessageChars": settings.max_message_chars,
            "maxHistoryMessages": settings.max_history_messages,
            "maxPageChars": settings.max_page_chars,
            "requestsPerMinute": settings.requests_per_minute,
            "maxConcurrentStreams": settings.max_concurrent_streams,
        },
        zitadel=zitadel,
    )

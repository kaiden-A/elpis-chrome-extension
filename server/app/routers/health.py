from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from ..config import Settings, get_settings

router = APIRouter(tags=["health"])


@router.get("/healthz")
def health(settings: Annotated[Settings, Depends(get_settings)]) -> dict:
    return {
        "ok": True,
        "version": settings.app_version,
        "authMode": settings.auth_mode,
        "elpisConfigured": settings.elpis_configured,
    }

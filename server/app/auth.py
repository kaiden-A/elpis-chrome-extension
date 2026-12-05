from __future__ import annotations

import hmac
from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import Depends, Header, HTTPException, status

from .config import Settings, get_settings
from .services.zitadel import ZitadelError, read_session


@dataclass(frozen=True)
class Principal:
    """The caller, after authentication."""

    id: str
    kind: Literal["local", "user"] = "local"
    email: str | None = None
    name: str | None = None


def _bearer(authorization: str | None) -> str:
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authorization header.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return token.strip()


def require_principal(
    settings: Annotated[Settings, Depends(get_settings)],
    authorization: Annotated[str | None, Header()] = None,
) -> Principal:
    """Authenticate the extension.

    Token mode is the local development mode. Zitadel mode verifies the signed
    session issued by `/v1/auth/exchange`; the dependency contract is the same.
    """
    if settings.auth_mode == "token":
        if not settings.extension_token:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="EXTENSION_TOKEN is not configured on the server.",
            )
        token = _bearer(authorization)
        if not hmac.compare_digest(token, settings.extension_token):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="That access token is not valid.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return Principal(id="local", name="Local user")

    if settings.auth_mode == "zitadel":
        if not settings.zitadel_configured:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Zitadel authentication is not configured on the server.",
            )
        token = _bearer(authorization)
        try:
            claims = read_session(settings, token)
        except ZitadelError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Your session expired. Sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            ) from exc
        email = claims.get("email") if isinstance(claims.get("email"), str) else None
        name = claims.get("name") if isinstance(claims.get("name"), str) else None
        return Principal(
            id=str(claims["sub"]),
            kind="user",
            email=email,
            name=name,
        )

    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Authentication mode is not supported.",
    )

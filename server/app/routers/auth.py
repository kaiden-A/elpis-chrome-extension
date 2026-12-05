from __future__ import annotations

import hmac
import logging
import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ..config import Settings, get_settings
from ..schemas import MeResponse
from ..schemas_auth import (
    AuthExchangeRequest,
    AuthSessionResponse,
    AuthStartRequest,
    AuthStartResponse,
)
from ..services.limits import rate_limiter
from ..services.zitadel import (
    ZitadelClient,
    ZitadelError,
    create_pkce_pair,
    create_session,
    make_auth_attempt,
    new_state_nonce,
    read_auth_attempt,
)

log = logging.getLogger(__name__)
router = APIRouter(prefix="/v1/auth", tags=["auth"])

CHROME_REDIRECT = re.compile(r"^https://[a-p]{32}\.chromiumapp\.org/?$")


def _client(settings: Settings) -> ZitadelClient:
    return ZitadelClient(
        issuer=settings.zitadel_issuer,
        client_id=settings.zitadel_client_id,
    )


def _redirect_uri(settings: Settings, requested: str) -> str:
    if settings.zitadel_redirect_uri:
        return settings.zitadel_redirect_uri
    if CHROME_REDIRECT.fullmatch(requested):
        return requested
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="The extension returned an invalid sign-in redirect URI.",
    )


@router.post("/start", response_model=AuthStartResponse)
async def start(
    payload: AuthStartRequest,
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthStartResponse:
    if settings.auth_mode != "zitadel":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")
    if not settings.zitadel_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Zitadel is not configured on the server.",
        )
    client_host = request.client.host if request.client else "unknown"
    rate_limiter.check(f"auth:{client_host}", 10)

    redirect_uri = _redirect_uri(settings, payload.redirectUri)
    verifier, challenge = create_pkce_pair()
    state, nonce = new_state_nonce()
    auth_id = make_auth_attempt(
        settings,
        state=state,
        nonce=nonce,
        code_verifier=verifier,
        redirect_uri=redirect_uri,
    )
    try:
        auth_url = await _client(settings).authorize_url(
            state=state,
            nonce=nonce,
            code_challenge=challenge,
            redirect_uri=redirect_uri,
        )
    except Exception as exc:  # noqa: BLE001 - discovery failure is a clear 502
        log.warning("Zitadel discovery failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach the sign-in provider.",
        ) from exc
    return AuthStartResponse(authUrl=auth_url, authId=auth_id)


@router.post("/exchange", response_model=AuthSessionResponse)
async def exchange(
    payload: AuthExchangeRequest,
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthSessionResponse:
    if settings.auth_mode != "zitadel":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")
    if not settings.zitadel_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Zitadel is not configured on the server.",
        )
    client_host = request.client.host if request.client else "unknown"
    rate_limiter.check(f"auth:{client_host}", 10)

    try:
        attempt = read_auth_attempt(settings, payload.authId)
        if not hmac.compare_digest(str(attempt.get("state", "")), payload.state):
            raise ZitadelError("state mismatch")
        client = _client(settings)
        tokens = await client.exchange_code(
            code=payload.code,
            code_verifier=str(attempt["code_verifier"]),
            redirect_uri=str(attempt["redirect_uri"]),
        )
        id_token = tokens.get("id_token")
        if not id_token:
            raise ZitadelError("the token response had no id_token")
        claims = await client.verify_id_token(id_token, nonce=str(attempt["nonce"]))
    except ZitadelError as exc:
        log.warning("Zitadel sign-in failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign-in could not be completed. Please try again.",
        ) from exc
    except Exception as exc:  # noqa: BLE001 - provider failures are not leaked
        log.warning("Zitadel exchange failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The sign-in provider did not answer.",
        ) from exc

    subject = str(claims.get("sub") or "")
    if not subject:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The sign-in provider did not identify the user.",
        )
    email = claims.get("email") if isinstance(claims.get("email"), str) else None
    name = claims.get("name") or claims.get("preferred_username")
    if not isinstance(name, str):
        name = None

    session = create_session(settings, subject=subject, email=email, name=name)
    return AuthSessionResponse(
        token=session,
        user=MeResponse(id=subject, kind="user", email=email, name=name),
    )


@router.post("/logout")
def logout() -> dict:
    # Sessions are signed, so the client drops its token. Rotating APP_SECRET
    # invalidates every outstanding session.
    return {"ok": True}

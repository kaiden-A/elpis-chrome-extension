from __future__ import annotations

import base64
import hashlib
import secrets
import time
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlencode

import httpx
import jwt

from ..config import Settings

SCOPE = "openid profile email"
CLOCK_SKEW_SECONDS = 60
AUTH_ATTEMPT_SECONDS = 600
PREFIX_SESSION = "sess_"
PREFIX_ATTEMPT = "auth_"
SESSION_ISSUER = "elpis-copilot"
SESSION_AUDIENCE = "elpis-extension"


class ZitadelError(RuntimeError):
    """A failure talking to Zitadel or reading its tokens."""


@dataclass
class ZitadelClient:
    issuer: str
    client_id: str
    _discovery: dict[str, Any] | None = field(default=None, init=False, repr=False)
    _jwks: dict[str, Any] | None = field(default=None, init=False, repr=False)

    @property
    def normalized_issuer(self) -> str:
        return self.issuer.rstrip("/")

    async def discovery(self) -> dict[str, Any]:
        if self._discovery is None:
            url = f"{self.normalized_issuer}/.well-known/openid-configuration"
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(url)
                response.raise_for_status()
                self._discovery = dict(response.json())
        return self._discovery

    async def authorize_url(
        self,
        *,
        state: str,
        nonce: str,
        code_challenge: str,
        redirect_uri: str,
    ) -> str:
        discovery = await self.discovery()
        params = {
            "client_id": self.client_id,
            "response_type": "code",
            "scope": SCOPE,
            "redirect_uri": redirect_uri,
            "state": state,
            "nonce": nonce,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
        return f"{discovery['authorization_endpoint']}?{urlencode(params)}"

    async def exchange_code(self, *, code: str, code_verifier: str, redirect_uri: str) -> dict:
        discovery = await self.discovery()
        payload = {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirect_uri,
            "client_id": self.client_id,
            "code_verifier": code_verifier,
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(discovery["token_endpoint"], data=payload)
        if response.status_code >= 400:
            raise ZitadelError(
                f"token exchange failed ({response.status_code}): {response.text[:600]}"
            )
        return response.json()

    async def verify_id_token(self, id_token: str, *, nonce: str) -> dict[str, Any]:
        discovery = await self.discovery()
        if self._jwks is None:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(discovery["jwks_uri"])
                response.raise_for_status()
                self._jwks = dict(response.json())

        try:
            kid = jwt.get_unverified_header(id_token).get("kid")
        except jwt.PyJWTError as exc:
            raise ZitadelError(f"malformed id_token: {exc}") from exc

        try:
            key_set = jwt.PyJWKSet.from_dict(self._jwks)
            key = key_set[kid] if kid else key_set.keys[0]
        except (jwt.PyJWTError, KeyError, IndexError) as exc:
            raise ZitadelError(f"unknown signing key: {exc}") from exc

        algorithms = discovery.get("id_token_signing_alg_values_supported") or ["RS256"]
        try:
            claims = jwt.decode(
                id_token,
                key.key,
                algorithms=[alg for alg in algorithms if alg != "none"],
                audience=self.client_id,
                issuer=self.normalized_issuer,
                options={"require": ["exp", "iat", "sub", "aud", "iss"]},
                leeway=CLOCK_SKEW_SECONDS,
            )
        except jwt.PyJWTError as exc:
            raise ZitadelError(f"id_token rejected: {exc}") from exc

        if claims.get("nonce") != nonce:
            raise ZitadelError("nonce mismatch")
        return claims


def create_pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest())
        .decode("ascii")
        .rstrip("=")
    )
    return verifier, challenge


def new_state_nonce() -> tuple[str, str]:
    return secrets.token_urlsafe(32), secrets.token_urlsafe(32)


def make_auth_attempt(
    settings: Settings,
    *,
    state: str,
    nonce: str,
    code_verifier: str,
    redirect_uri: str,
) -> str:
    now = int(time.time())
    payload = {
        "typ": "auth_attempt",
        "state": state,
        "nonce": nonce,
        "code_verifier": code_verifier,
        "redirect_uri": redirect_uri,
        "iat": now,
        "exp": now + AUTH_ATTEMPT_SECONDS,
    }
    return PREFIX_ATTEMPT + jwt.encode(payload, settings.app_secret, algorithm="HS256")


def read_auth_attempt(settings: Settings, token: str) -> dict[str, Any]:
    if not token.startswith(PREFIX_ATTEMPT):
        raise ZitadelError("invalid auth attempt")
    try:
        payload = jwt.decode(
            token[len(PREFIX_ATTEMPT) :],
            settings.app_secret,
            algorithms=["HS256"],
            options={"require": ["exp", "iat", "typ", "state", "nonce", "code_verifier"]},
            leeway=10,
        )
    except jwt.PyJWTError as exc:
        raise ZitadelError("the sign-in attempt expired; try again") from exc
    if payload.get("typ") != "auth_attempt":
        raise ZitadelError("invalid auth attempt")
    return payload


def create_session(
    settings: Settings,
    *,
    subject: str,
    email: str | None,
    name: str | None,
) -> str:
    now = int(time.time())
    payload = {
        "typ": "session",
        "sub": subject,
        "email": email,
        "name": name,
        "iss": SESSION_ISSUER,
        "aud": SESSION_AUDIENCE,
        "iat": now,
        "exp": now + max(1, settings.auth_session_days) * 86_400,
    }
    return PREFIX_SESSION + jwt.encode(payload, settings.app_secret, algorithm="HS256")


def read_session(settings: Settings, token: str) -> dict[str, Any]:
    if not token.startswith(PREFIX_SESSION):
        raise ZitadelError("invalid session")
    try:
        payload = jwt.decode(
            token[len(PREFIX_SESSION) :],
            settings.app_secret,
            algorithms=["HS256"],
            audience=SESSION_AUDIENCE,
            issuer=SESSION_ISSUER,
            options={"require": ["exp", "iat", "sub", "typ"]},
            leeway=10,
        )
    except jwt.PyJWTError as exc:
        raise ZitadelError("the session expired; sign in again") from exc
    if payload.get("typ") != "session":
        raise ZitadelError("invalid session")
    return payload

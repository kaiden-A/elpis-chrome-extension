# Elpis Copilot API

FastAPI backend for the Elpis Copilot Chrome extension. It owns the Elpis API
key, the A2UI catalog and prompt contract, page-context sanitization, and the
extension auth boundary.

## Local development

```bash
cd server
cp .env.example .env        # then fill in the Elpis values
uv sync
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8787
```

The extension talks to `http://127.0.0.1:8787` by default.

`AUTH_MODE=token` is the local mode: the extension sends `EXTENSION_TOKEN` as a
bearer token. `AUTH_MODE=zitadel` issues a signed session after the Zitadel
authorization-code + PKCE flow.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/healthz` | no | health and configuration summary |
| GET | `/v1/config` | no | auth mode, catalog ID, public limits |
| GET | `/v1/me` | yes | current principal |
| POST | `/v1/auth/start` | no | start Zitadel sign-in |
| POST | `/v1/auth/exchange` | no | exchange the code for a session |
| POST | `/v1/auth/logout` | no | client drops its signed session |
| POST | `/v1/chat` | yes | SSE chat turn |
| POST | `/v1/actions` | yes | SSE A2UI action turn |

## A2UI

- `catalogs/elpis.catalog.json` is generated from the TypeScript catalog:
  `npm run catalog:export` in the repository root.
- `catalogs/examples/*.json` are validated few-shot examples loaded into the
  A2UI prompt.
- The A2UI agent SDK streams and validates model output. Surface IDs are
  rewritten per turn so repeated model IDs cannot collide in the renderer.

## Zitadel

Create a **Native** application with PKCE (no client secret) and add
`https://<extension-id>.chromiumapp.org/` as a redirect URI. Then set:

```dotenv
AUTH_MODE=zitadel
APP_SECRET=<32+ random characters>
ZITADEL_BASE_URL=https://<instance>.zitadel.cloud
ZITADEL_CLIENT_ID=<native app client id>
```

Sessions are signed with `APP_SECRET` and last `AUTH_SESSION_DAYS` (default 30).
Rotating the secret invalidates all sessions.

## Checks

```bash
uv run pytest
uv run ruff check .
uv run ruff format --check .
uv run pyright
```

## Docker

```bash
docker build -t elpis-api .
docker run --rm -p 8080:8080 --env-file .env elpis-api
```

# Elpis Copilot

A page-aware AI copilot that opens in Chrome's native side panel and answers with
**real interfaces**, not just paragraphs. The model composes charts, tables, quizzes,
checklists and timelines from a fixed A2UI catalog; the client renders them as native
React components.

![Elpis side panel](docs/screenshots/side-panel.png)

## How it fits together

```
Chrome extension (WXT + React 19)
├── side panel ............ chat, page context, A2UI renderer
├── canvas ................ full-tab view of a saved surface
├── background ............ opens the panel, selection context menu
└── local storage ......... token, conversations, saved surfaces

        │ HTTPS, bearer token, SSE
        ▼

FastAPI BFF (/server)
├── token auth (local) or Zitadel OIDC session (hosted)
├── page-context sanitization
├── A2UI catalog, prompt, validation and surface-ID rewriting
├── rate limits and request caps
└── Elpis streaming client

        │ server-to-server, Elpis agent key
        ▼

Elpis (LibreChat Agents API)
└── dedicated tool-free agent, e.g. "Elpis Browser Copilot"
```

The Elpis key never reaches the extension. The extension only holds a local access
token or a signed Elpis session token. The BFF is not a second AI engine; it is the
trusted adapter that keeps the A2UI contract, validation and auth out of the browser.

## What works

- Chrome side panel with streamed prose and A2UI surfaces
- Catalog: `Column`, `Row`, `Card`, `Text`, `Divider`, `Button`, `TextField`,
  `CheckBox`, `ChoicePicker`, `List`, `Tabs`, `Icon`, `Chart`, `DataTable`,
  `MetricCard`, `Quiz`, `Checklist`, `Timeline`, `Callout`, `Sources`
- Interactive quiz (practice feedback, score, review), sortable tables, CSV copy,
  checklist toggles, external links
- “Open in canvas” full-tab view for a surface, with print
- Page context via `activeTab` + `chrome.scripting` (on demand), including tables
  and the current selection
- Conversation history and A2UI surfaces persisted in extension storage
- A2UI Button actions routed through `POST /v1/actions`
- Local token auth and Zitadel OIDC sign-in on the server
- Server tests, catalog export/parity check, page-extraction smoke test

Verified against the real Elpis deployment: streamed prose, a 5-question quiz, a
bar chart + exact table + metric card, and a quiz grounded in supplied page text.
The Zitadel authorize URL is generated correctly; the remaining setup step is
registering the extension redirect URI on the Native app.

The only external blocker is a valid Elpis Agent API Key. See
[Troubleshooting](#troubleshooting).

## Quick start

### 0. Install

From the repository root:

```bash
npm install
cd server && uv sync
cd ..
```

### 1. Create the Elpis agent

In Elpis:

1. Create an agent named **Elpis Browser Copilot**.
2. Use **DeepSeek V4 Flash** (or Gemini 3.5 Flash) and leave **tools off**.
3. Keep the agent instructions minimal; the BFF supplies the A2UI prompt.
4. Copy the agent id from the URL or Advanced Settings. It looks like
   `agent_xxxxxxxxxxxxxxxxx`.
5. Go to **Settings → Data & Privacy → Agent API Keys**, create a key with no
   expiry, and copy it once.

### 2. Configure the server

```bash
cd server
cp .env.example .env
```

Fill in:

```dotenv
ELPIS_URL=https://elpis.example.com
ELPIS_AGENT_ID=agent_...
ELPIS_AGENT_API_KEY=sk-...
AUTH_MODE=token
EXTENSION_TOKEN=<a long random string>
```

`ELPIS_URL` accepts either the host or the full `.../api/agents/v1` base.
`EXTENSION_TOKEN` is only for local development. Never put the Elpis key in the
extension or in a committed file.

### 3. Run both the server and WXT

From the repository root:

```bash
npm run dev
```

This starts the FastAPI server on `http://127.0.0.1:8787` and the WXT dev build,
prints prefixed `[server]` / `[wxt]` logs, waits for the API health check, and
stops both when you press `Ctrl+C`.

Useful variants:

```bash
npm run dev:server       # API only
npm run dev:wxt          # WXT only
npm run dev -- --no-browser   # both, without opening a browser
```

The script uses `uv run --directory server`, so `uv` must be on your PATH. The
extension API URL and all secrets still come from `server/.env`.

If the server log says `authMode: zitadel`, add the extension redirect URI in
Zitadel before signing in; see [Zitadel sign-in](#zitadel-sign-in-hosted). For
local token testing, set `AUTH_MODE=token` in `server/.env` and restart.

### 4. Open the extension

With `npm run dev`, WXT opens a Chrome window with the development extension. If
you used `--no-browser`, load `.output/chrome-mv3-dev` manually from
`chrome://extensions` → **Load unpacked**.

For a production build:

```bash
npm run build
```

then load `.output/chrome-mv3`.

On first open, paste the value of `EXTENSION_TOKEN` from `server/.env` into the
setup screen (when `AUTH_MODE=token`), or use **Sign in with Elysiaa SSO** (when
`AUTH_MODE=zitadel`).

### 5. Try it

- Open a normal article, click **Use this page**, and ask for a summary.
- Choose **Quiz** and ask for a quiz from the page.
- Choose **Analyze** and ask to chart the data.
- Click **Open in canvas** on a result.

Chrome does not allow extensions to read `chrome://` pages, the Web Store, or PDF
viewer internals. A selection works on PDFs where Chrome exposes it.

## Zitadel sign-in (hosted)

The server already supports Zitadel. To enable it:

1. In Zitadel, create a **Native** application (not Web) with **PKCE** and no
   client secret. Name it **Elpis Chrome**.
2. Add a redirect URI:

   ```
   https://<extension-id>.chromiumapp.org/
   ```

   The trailing slash matters. For the current unpacked build the id is
   `kmfpomgcngmhbmopjhecahkemmigmdlc`, so the URI is:

   ```
   https://kmfpomgcngmhbmopjhecahkemmigmdlc.chromiumapp.org/
   ```

   Add the published Chrome Web Store id’s URI too when you have it.
3. Put these in `server/.env`:

   ```dotenv
   AUTH_MODE=zitadel
   APP_SECRET=<at least 32 random characters>
   ZITADEL_BASE_URL=https://<instance>.zitadel.cloud
   ZITADEL_CLIENT_ID=<native app client id>
   ```

   `ZITADEL_ISSUER` is also accepted as an alias for `ZITADEL_BASE_URL`.
   Optionally set `ZITADEL_REDIRECT_URI` to pin one redirect instead of accepting
   the extension-provided `chromiumapp.org` URL.
4. Restart the server. The extension reads `/v1/config` and shows
   **Sign in with Elysiaa SSO** instead of the token form.

Any user who completes Zitadel sign-in can use the hosted API. There is no email
allowlist in v1. Sessions are signed with `APP_SECRET` for `AUTH_SESSION_DAYS`
(default 30); rotating the secret invalidates every session.

### Auth flow

1. Extension calls `POST /v1/auth/start` with its `chrome.identity` redirect URL.
2. Server generates PKCE verifier, state and nonce, stores them in a signed
   short-lived `authId`, and returns the Zitadel authorize URL.
3. Extension opens the URL with `chrome.identity.launchWebAuthFlow`.
4. Zitadel redirects back with `code` and `state`.
5. Extension calls `POST /v1/auth/exchange`; the server exchanges the code, verifies
   the ID token against Zitadel JWKS, and returns a signed session token.

## A2UI catalog

The TypeScript catalog is the source of truth:

- `lib/a2ui/apis.ts` — component schemas, names, catalog id, prompt instructions
- `lib/a2ui/catalog.ts` — React implementations composed with the Basic Catalog
- `components/a2ui/*` — the custom React components
- `server/catalogs/elpis.catalog.json` — generated JSON used by the Python agent SDK
- `server/catalogs/examples/*.json` — validated few-shot examples

Regenerate and check the server copy after changing a schema:

```bash
npm run catalog:export
npm run catalog:check
```

The model can only compose components in the catalog. Every message is validated by
`a2ui-agent-sdk`; unknown components, dangling child ids, or bad fields are rejected
before they reach the renderer.

The server only attaches the full catalog and few-shot examples when the chosen mode
or the message suggests a visual (quiz, chart, table, analysis, plan, steps, …).
Simple chat uses a short prompt: roughly 2k input tokens instead of 14k, and answers
in about a second on the current Elpis route.

## API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/healthz` | no | health/config summary |
| GET | `/v1/config` | no | auth mode, catalog id, public limits |
| GET | `/v1/me` | yes | current principal |
| POST | `/v1/auth/start` | no | begin Zitadel sign-in |
| POST | `/v1/auth/exchange` | no | finish Zitadel sign-in |
| POST | `/v1/auth/logout` | no | client drops its session |
| POST | `/v1/chat` | yes | SSE chat turn |
| POST | `/v1/actions` | yes | SSE A2UI action turn |

SSE events are `meta`, `text`, `a2ui`, `ui_error`, `done`, and `error`. A2UI
messages are sent as individual `a2ui` events with the wire envelope.

## Checks

```bash
npm run compile
npm run catalog:check
npm run smoke:page
npm run build

cd server
uv run pytest
uv run ruff check .
uv run ruff format --check .
uv run pyright
```

`npm run smoke:page` runs the page extractor in a real Chromium page and asserts
that article text, tables and selection are captured without form values or
navigation leaking in.

## Deploying

`server/Dockerfile` is a two-stage uv image ready for Cloud Run:

```bash
gcloud run deploy elpis-api \
  --source server \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --timeout 300 \
  --concurrency 8 \
  --min-instances 1 \
  --max-instances 1 \
  --set-env-vars AUTH_MODE=zitadel,ZITADEL_BASE_URL=https://<instance>.zitadel.cloud,ZITADEL_CLIENT_ID=<client-id>,CORS_ORIGINS=chrome-extension://<published-extension-id> \
  --set-secrets ELPIS_AGENT_API_KEY=elpis-agent-key:latest,APP_SECRET=elpis-app-secret:latest
```

`--allow-unauthenticated` only lets the request reach the app; every API route except
`/healthz`, `/v1/config` and the Zitadel sign-in handshake still requires a valid
session. Put the Cloud Run URL in the extension build:

```bash
VITE_API_BASE_URL=https://elpis-api-....run.app npm run build
```

and add the origin to `host_permissions` in `wxt.config.ts` if it is not covered.
Keep `--max-instances=1` until rate limits move to a shared store. The current
hosted auth is stateless (signed sessions), so there is no session database to run
or migrate yet. Add Postgres only when you introduce server-side conversation
storage or per-user daily quotas.

## Repository layout

```
entrypoints/
  background.ts             panel behavior, command, selection menu
  sidepanel/                chat UI + A2UI host
  canvas/                   full-tab surface viewer
components/
  a2ui/                     custom A2UI components + markdown
  sidepanel/                header, composer, messages, sheets
  ui/                       inline icons
lib/
  a2ui/                     catalog, processor hook, surface host
  api.ts                    fetch + SSE client
  auth.ts                   token storage
  canvas.ts                 saved surface store
  page-context.ts           activeTab capture
  page-extract.ts           injected extraction function
  store.ts                  conversations + settings
server/
  app/                      FastAPI, auth, A2UI, Elpis client
  catalogs/                 generated catalog + examples
  tests/                    pytest suite
scripts/
  export-catalog.ts         TS catalog -> server JSON
  page-context-smoke.ts     Chromium extraction check
```

## Troubleshooting

**Elpis returns `401 invalid_api_key`.** Generate a fresh **Agent API Key** in
Elpis, check that it has no expiry or a future expiry, paste it into
`ELPIS_AGENT_API_KEY`, and restart the server. The key is shown only once.

**`503 Elpis is not configured`.** `ELPIS_AGENT_ID` or `ELPIS_AGENT_API_KEY` is
missing from `server/.env`, or the server was not restarted.

**Zitadel says the redirect URI is invalid.** Add the exact
`https://<extension-id>.chromiumapp.org/` URI to the **Native** app. Do not use a
different path, and keep the trailing slash. If Zitadel says
`The requested redirect_uri is missing in the client configuration`, this is the
missing step. The current unpacked build reports the id
`kmfpomgcngmhbmopjhecahkemmigmdlc`; add
`https://kmfpomgcngmhbmopjhecahkemmigmdlc.chromiumapp.org/`.

**“Elpis needs permission to read this page.”** The side panel stays open across
tabs, but Chrome only grants `activeTab` for the tab where you invoked Elpis. Click
**Allow page access** in the composer and accept Chrome’s prompt, or click the Elpis
toolbar button while on that page and try again. When Chrome hides the tab URL, the
prompt covers `http`/`https` pages; when it knows the site, it asks for that site
only. Protected pages and PDF viewers still cannot be read. Select text and use the
context menu as a fallback.

**The extension shows the token screen after restarting the server.** In
`AUTH_MODE=token`, the token stays in `chrome.storage.local`; clear it from
Settings and reconnect if you rotated `EXTENSION_TOKEN`.

**CORS fails in a browser preview.** The server only allows the preview origins
(`http://127.0.0.1:4173`, `http://localhost:4173`) in token mode. The extension
origin is always accepted via `chrome-extension://[a-p]{32}`.

## Security notes

- `server/.env` is ignored by git. Do not commit keys.
- The extension never receives the Elpis key.
- Page text, selection, and tables are sent only when the user enables page
  context and sends a turn. Form values, inputs, and contenteditable content are
  excluded by the extractor.
- A2UI is data-only: no HTML, JavaScript, or arbitrary components. Markdown is
  sanitized with DOMPurify; links open only for `http`/`https`.
- The server caps request body sizes, page text, history, output tokens, and
  concurrent streams, and rate-limits by principal.
- Rotate `EXTENSION_TOKEN`, `APP_SECRET`, or the Elpis Agent API Key immediately if
  one leaks.

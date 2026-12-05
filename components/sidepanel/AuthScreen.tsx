import { useState } from "react";

import { Brand } from "./Brand";
import { API_BASE } from "@/lib/api";
import type { PublicConfig } from "@/lib/types";

export function AuthScreen({
  config,
  busy,
  error,
  onConnect,
  onZitadel,
}: {
  config: PublicConfig | null;
  busy: boolean;
  error: string | null;
  onConnect: (token: string) => void;
  onZitadel: () => void;
}) {
  const [token, setToken] = useState("");
  const isZitadel = config?.authMode === "zitadel";

  return (
    <div className="ec-auth">
      <div className="ec-auth-glow" aria-hidden="true" />
      <div className="ec-auth-card">
        <Brand />
        <h1>Your page, with a brain.</h1>
        <p className="ec-auth-lede">
          Ask about what you are reading, turn it into a quiz, or build a clear chart from the
          data in front of you.
        </p>

        {isZitadel ? (
          <div className="ec-auth-sso">
            <button type="button" className="ec-sso-button" onClick={onZitadel} disabled={busy}>
              <span className="ec-sso-mark" aria-hidden="true">
                E
              </span>
              <span>{busy ? "Opening sign-in…" : "Sign in with Elysiaa SSO"}</span>
            </button>
            <p className="ec-auth-note">
              You will be sent to your organization&apos;s Zitadel sign-in page, then returned
              here.
            </p>
          </div>
        ) : (
          <form
            className="ec-auth-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (token.trim()) onConnect(token.trim());
            }}
          >
            <label htmlFor="elpis-token">Access token</label>
            <input
              id="elpis-token"
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Paste the token from server/.env"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" className="ec-primary-button" disabled={busy || !token.trim()}>
              {busy ? "Connecting…" : "Connect"}
            </button>
          </form>
        )}

        {error ? <div className="ec-auth-error">{error}</div> : null}

        <div className="ec-auth-foot">
          <span>Server</span>
          <code>{API_BASE}</code>
        </div>
      </div>
      <div className="ec-auth-credit">Elpis · a quieter way to work with the web</div>
    </div>
  );
}

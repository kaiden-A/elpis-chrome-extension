import { useEffect } from "react";

import { Icon } from "@/components/ui/Icon";
import { API_BASE } from "@/lib/api";
import type { Me, PublicConfig, Settings } from "@/lib/types";

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="ec-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="ec-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="ec-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="ec-icon-button" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SettingsSheet({
  me,
  config,
  settings,
  onSettingsChange,
  onClose,
  onSignOut,
  onClearHistory,
}: {
  me: Me | null;
  config: PublicConfig | null;
  settings: Settings;
  onSettingsChange: (settings: Settings) => void;
  onClose: () => void;
  onSignOut: () => void;
  onClearHistory: () => void;
}) {
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="ec-sheet-body">
        <section className="ec-settings-section">
          <div className="ec-settings-label">Signed in as</div>
          <div className="ec-settings-value">
            {me?.name || me?.email || "Local user"}
            {me?.kind === "local" ? <span className="ec-pill">local</span> : null}
          </div>
        </section>

        <section className="ec-settings-section">
          <div className="ec-settings-label">Appearance</div>
          <div className="ec-segmented">
            {(["system", "light", "dark"] as const).map((theme) => (
              <button
                key={theme}
                type="button"
                className={settings.theme === theme ? "is-active" : undefined}
                onClick={() => onSettingsChange({ ...settings, theme })}
              >
                {theme}
              </button>
            ))}
          </div>
        </section>

        <section className="ec-settings-section">
          <div className="ec-settings-label">Server</div>
          <code className="ec-settings-code">{API_BASE}</code>
          <div className="ec-settings-meta">
            v{config?.appVersion ?? "0.1.0"} · {config?.authMode ?? "token"} auth
          </div>
        </section>

        <section className="ec-settings-section">
          <button type="button" className="ec-danger-button" onClick={onClearHistory}>
            Clear chat history
          </button>
          <button type="button" className="ec-secondary-button" onClick={onSignOut}>
            Sign out
          </button>
        </section>
      </div>
    </Modal>
  );
}

export function HistorySheet({
  conversations,
  activeId,
  onSelect,
  onDelete,
  onNew,
  onClose,
}: {
  conversations: { id: string; title: string; updatedAt: number; messages: unknown[] }[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Conversations" onClose={onClose}>
      <div className="ec-sheet-body">
        <button type="button" className="ec-new-chat-button" onClick={onNew}>
          <Icon name="plus" size={16} />
          New conversation
        </button>
        {conversations.length === 0 ? (
          <div className="ec-empty-list">Nothing here yet. Start with the page in front of you.</div>
        ) : (
          <ul className="ec-history-list">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  className={`ec-history-item${conversation.id === activeId ? " is-active" : ""}`}
                  onClick={() => onSelect(conversation.id)}
                >
                  <span className="ec-history-title">{conversation.title}</span>
                  <span className="ec-history-meta">
                    {relativeTime(conversation.updatedAt)} · {conversation.messages.length} messages
                  </span>
                </button>
                <button
                  type="button"
                  className="ec-icon-button ec-history-delete"
                  aria-label={`Delete ${conversation.title}`}
                  onClick={() => onDelete(conversation.id)}
                >
                  <Icon name="trash" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

function relativeTime(timestamp: number): string {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

import { useEffect, useRef } from "react";

import { Icon } from "@/components/ui/Icon";
import type { Mode, PageContext } from "@/lib/types";
import { PageChip } from "./PageChip";

const MODES: { value: Mode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "answer", label: "Answer" },
  { value: "quiz", label: "Quiz" },
  { value: "analyze", label: "Analyze" },
  { value: "plan", label: "Plan" },
];

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  streaming,
  mode,
  onModeChange,
  page,
  onCapturePage,
  onClearPage,
  onAllowPage,
  pageLoading,
  pageError,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  page: PageContext | null;
  onCapturePage: () => void;
  onClearPage: () => void;
  onAllowPage?: () => void;
  pageLoading: boolean;
  pageError: string | null;
}) {
  const textarea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 150)}px`;
  }, [value]);

  const submit = () => {
    if (streaming || !value.trim()) return;
    onSend();
  };

  return (
    <div className="ec-composer">
      <div className="ec-composer-top">
        <PageChip
          page={page}
          loading={pageLoading}
          error={pageError}
          onCapture={onCapturePage}
          onClear={onClearPage}
          onAllow={onAllowPage}
        />
        <label className="ec-mode">
          <span className="sr-only">Answer mode</span>
          <select value={mode} onChange={(event) => onModeChange(event.target.value as Mode)}>
            {MODES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ec-composer-box">
        <textarea
          ref={textarea}
          rows={1}
          value={value}
          placeholder="Ask about this page…"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          aria-label="Message Elpis"
        />
        {streaming ? (
          <button type="button" className="ec-send is-stop" onClick={onStop} aria-label="Stop answering">
            <Icon name="stop" size={16} />
          </button>
        ) : (
          <button
            type="button"
            className="ec-send"
            onClick={submit}
            disabled={!value.trim()}
            aria-label="Send message"
          >
            <Icon name="send" size={16} />
          </button>
        )}
      </div>
      <div className="ec-composer-hint">Enter to send · Shift + Enter for a new line</div>
    </div>
  );
}

import type { SurfaceModel } from "@a2ui/web_core";

import { Markdown } from "@/components/a2ui/Markdown";
import { Icon } from "@/components/ui/Icon";
import { SurfaceView } from "@/lib/a2ui/SurfaceView";
import type { ElpisComponent } from "@/lib/a2ui/useA2ui";
import type { ChatMessage } from "@/lib/types";
function Typing() {
  return (
    <span className="ec-typing" aria-label="Elpis is writing">
      <span />
      <span />
      <span />
    </span>
  );
}

export function MessageBubble({
  message,
  surface,
  onOpenCanvas,
}: {
  message: ChatMessage;
  surface?: SurfaceModel<ElpisComponent>;
  onOpenCanvas?: (message: ChatMessage) => void;
}) {
  if (message.role === "user") {
    return (
      <div className="ec-msg is-user">
        <div className="ec-msg-bubble">{message.content}</div>
      </div>
    );
  }

  return (
    <div className="ec-msg is-assistant">
      <div className="ec-msg-avatar" aria-hidden="true">
        <img src="/elpis.png" alt="" />
      </div>
      <div className="ec-msg-body">
        {(() => {
          const offset = message.surfaceOffset;
          const before =
            offset === undefined ? message.content : message.content.slice(0, offset);
          const after = offset === undefined ? "" : message.content.slice(offset);
          return (
            <>
              {before ? (
                <div className="ec-msg-prose">
                  <Markdown text={before} />
                  {!after && message.status === "streaming" ? <span className="ec-caret" /> : null}
                </div>
              ) : null}
              {!before && !after && message.status === "streaming" ? <Typing /> : null}
              {surface ? <SurfaceView surface={surface} /> : null}
              {surface && onOpenCanvas ? (
                <div className="ec-surface-tools">
                  <button
                    type="button"
                    className="ec-surface-tool"
                    onClick={() => onOpenCanvas(message)}
                  >
                    <Icon name="external" size={12} />
                    Open in canvas
                  </button>
                </div>
              ) : null}
              {after ? (
                <div className="ec-msg-prose ec-msg-after">
                  <Markdown text={after} />
                  {message.status === "streaming" ? <span className="ec-caret" /> : null}
                </div>
              ) : null}
            </>
          );
        })()}
        {message.uiError ? (
          <div className="ec-inline-warning">
            <Icon name="spark" size={14} />
            <span>Part of this answer could not be drawn. {message.uiError}</span>
          </div>
        ) : null}
        {message.error ? (
          <div className="ec-inline-error">
            <Icon name="retry" size={14} />
            <span>{message.error}</span>
          </div>
        ) : null}
        {message.status === "stopped" ? <div className="ec-stopped">Stopped</div> : null}
      </div>
    </div>
  );
}

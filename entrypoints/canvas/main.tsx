import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import "@/assets/styles/tokens.css";
import "@/assets/styles/app.css";
import { Brand } from "@/components/sidepanel/Brand";
import { Icon } from "@/components/ui/Icon";
import { loadCanvasSurface } from "@/lib/canvas";
import type { CanvasEntry } from "@/lib/canvas";
import { createProcessor, useA2ui } from "@/lib/a2ui/useA2ui";
import { SurfaceView } from "@/lib/a2ui/SurfaceView";

function Canvas() {
  const [entry, setEntry] = useState<CanvasEntry | null>(null);
  const [missing, setMissing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [processor] = useState(() =>
    createProcessor(() => {
      setNotice("This action continues in the side panel.");
      window.setTimeout(() => setNotice(null), 2600);
    }),
  );
  const { surfaceMap } = useA2ui(processor);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) {
      setMissing(true);
      return;
    }
    void loadCanvasSurface(id).then((loaded) => {
      if (!loaded) {
        setMissing(true);
        return;
      }
      setEntry(loaded);
      for (const message of loaded.messages) {
        try {
          processor.processMessages(message as never);
        } catch {
          // A stale surface should show the rest of the canvas.
        }
      }
    });
  }, [processor]);

  const surface = entry ? surfaceMap.get(entry.surfaceId) : undefined;

  return (
    <div className="ec-canvas-page">
      <header className="ec-canvas-header">
        <Brand />
        <div className="ec-canvas-meta">
          <span>{entry?.title ?? "Canvas"}</span>
          <button type="button" className="ec-secondary-button" onClick={() => window.print()}>
            Print
          </button>
          <button type="button" className="ec-icon-button" onClick={() => window.close()} aria-label="Close canvas">
            <Icon name="close" size={16} />
          </button>
        </div>
      </header>
      <main className="ec-canvas-main">
        {missing ? (
          <div className="ec-canvas-empty">
            <h1>Nothing pinned yet.</h1>
            <p>Open a chart or quiz in the side panel and choose “Open in canvas”.</p>
          </div>
        ) : surface ? (
          <div className="ec-canvas-surface">
            <SurfaceView surface={surface} />
          </div>
        ) : (
          <div className="ec-canvas-empty">
            <h1>Loading surface…</h1>
          </div>
        )}
      </main>
      {notice ? <div className="ec-toast">{notice}</div> : null}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Canvas />);

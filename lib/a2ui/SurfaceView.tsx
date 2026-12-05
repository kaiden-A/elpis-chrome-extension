import { A2uiSurface, MarkdownComponentContext } from "@a2ui/react";
import type { SurfaceModel } from "@a2ui/web_core";

import { Markdown } from "@/components/a2ui/Markdown";
import type { ElpisComponent } from "./useA2ui";

function MarkdownBlock({ markdown }: { markdown: string }) {
  return <Markdown text={markdown} />;
}

export function SurfaceView({ surface }: { surface: SurfaceModel<ElpisComponent> }) {
  return (
    <MarkdownComponentContext.Provider value={MarkdownBlock}>
      <div className="ec-a2ui">
        <A2uiSurface surface={surface} />
      </div>
    </MarkdownComponentContext.Provider>
  );
}

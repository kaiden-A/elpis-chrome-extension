import { useEffect, useMemo, useState } from "react";
import { MessageProcessor } from "@a2ui/web_core";
import type { ActionListener, SurfaceModel } from "@a2ui/web_core";
import type { ReactCatalogComponent } from "@a2ui/react";

import { elpisCatalog } from "./catalog";

export type ElpisComponent = ReactCatalogComponent;

export function createProcessor(onAction?: ActionListener): MessageProcessor<ElpisComponent> {
  return new MessageProcessor<ElpisComponent>([elpisCatalog], onAction);
}

export function rendererCapabilities(processor: MessageProcessor<ElpisComponent>) {
  return processor.getRendererCapabilities({ versions: ["1.0"] });
}

export function useA2ui(processor: MessageProcessor<ElpisComponent>) {
  const [surfaces, setSurfaces] = useState<SurfaceModel<ElpisComponent>[]>(() =>
    Array.from(processor.model.surfacesMap.values()),
  );

  useEffect(() => {
    const sync = () => setSurfaces(Array.from(processor.model.surfacesMap.values()));
    const created = processor.onSurfaceCreated(sync);
    const deleted = processor.onSurfaceDeleted(sync);
    sync();
    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
    };
  }, [processor]);

  const surfaceMap = useMemo(
    () => new Map(surfaces.map((surface) => [surface.id, surface])),
    [surfaces],
  );

  return { surfaces, surfaceMap };
}

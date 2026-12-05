import { useMemo } from "react";
import { createComponentImplementation } from "@a2ui/react";

import { TimelineApi } from "@/lib/a2ui/apis";

export const Timeline = createComponentImplementation(TimelineApi, ({ props }) => {
  const items = useMemo(() => props.items.slice(0, 16), [props.items]);
  return (
    <div className="ec-timeline">
      {props.title ? <div className="ec-section-title">{props.title}</div> : null}
      <ol>
        {items.map((item, index) => (
          <li key={`${item.title}-${index}`} className={`is-${item.status ?? "upcoming"}`}>
            <div className="ec-timeline-rail" aria-hidden="true">
              <span />
            </div>
            <div className="ec-timeline-body">
              <div className="ec-timeline-title-row">
                <div className="ec-timeline-title">{item.title}</div>
                {item.meta ? <div className="ec-timeline-meta">{item.meta}</div> : null}
              </div>
              {item.detail ? <div className="ec-timeline-detail">{item.detail}</div> : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
});

import { createComponentImplementation } from "@a2ui/react";

import { MetricCardApi } from "@/lib/a2ui/apis";

export const MetricCard = createComponentImplementation(MetricCardApi, ({ props }) => {
  const trend = props.trend ?? "flat";
  const sentiment = props.sentiment ?? "neutral";
  return (
    <div className="ec-metric">
      <div className="ec-metric-label">{props.label}</div>
      <div className="ec-metric-value-row">
        <div className="ec-metric-value">{props.value}</div>
        {props.delta ? (
          <span className={`ec-metric-delta is-${sentiment} is-${trend}`}>
            {trend === "up" ? "↑" : trend === "down" ? "↓" : "→"} {props.delta}
          </span>
        ) : null}
      </div>
      {props.caption ? <div className="ec-metric-caption">{props.caption}</div> : null}
    </div>
  );
});

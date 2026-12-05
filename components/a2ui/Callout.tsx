import { createComponentImplementation } from "@a2ui/react";

import { CalloutApi } from "@/lib/a2ui/apis";

import { Markdown } from "./Markdown";

const ICONS = {
  info: "i",
  success: "✓",
  warning: "!",
  danger: "!",
} as const;

export const Callout = createComponentImplementation(CalloutApi, ({ props }) => (
  <div className={`ec-callout is-${props.tone}`}>
    <div className="ec-callout-icon" aria-hidden="true">
      {ICONS[props.tone]}
    </div>
    <div className="ec-callout-main">
      {props.title ? <div className="ec-callout-title">{props.title}</div> : null}
      <Markdown text={props.body} />
    </div>
  </div>
));

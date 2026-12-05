import { useMemo, useState } from "react";
import { createComponentImplementation } from "@a2ui/react";

import { ChecklistApi } from "@/lib/a2ui/apis";

export const Checklist = createComponentImplementation(ChecklistApi, ({ props }) => {
  const items = useMemo(() => props.items.slice(0, 20), [props.items]);
  const [checked, setChecked] = useState<boolean[]>(() => items.map((item) => item.done ?? false));
  const done = checked.filter(Boolean).length;
  const percent = items.length ? Math.round((done / items.length) * 100) : 0;

  const toggle = (index: number) => {
    setChecked((current) => {
      const next = [...current];
      next[index] = !next[index];
      return next;
    });
  };

  return (
    <div className="ec-checklist">
      <div className="ec-checklist-head">
        <div>
          {props.title ? <div className="ec-section-title">{props.title}</div> : null}
          <div className="ec-section-caption">
            {done} of {items.length} done
          </div>
        </div>
        <div className="ec-checklist-percent">{percent}%</div>
      </div>
      <div className="ec-checklist-progress">
        <span style={{ width: `${percent}%` }} />
      </div>
      <ul>
        {items.map((item, index) => (
          <li key={`${item.text}-${index}`}>
            <label>
              <input type="checkbox" checked={checked[index] ?? false} onChange={() => toggle(index)} />
              <span className={checked[index] ? "is-done" : undefined}>{item.text}</span>
            </label>
            {item.note ? <div className="ec-checklist-note">{item.note}</div> : null}
          </li>
        ))}
      </ul>
    </div>
  );
});

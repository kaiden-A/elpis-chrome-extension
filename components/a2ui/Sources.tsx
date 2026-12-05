import { useMemo } from "react";
import { createComponentImplementation } from "@a2ui/react";

import { SourcesApi } from "@/lib/a2ui/apis";
import { domainOf, openExternal, safeUrl } from "@/lib/external";

export const Sources = createComponentImplementation(SourcesApi, ({ props }) => {
  const items = useMemo(() => props.items.slice(0, 8), [props.items]);
  return (
    <div className="ec-sources">
      {props.title ? <div className="ec-section-title">{props.title}</div> : null}
      <ol>
        {items.map((item, index) => {
          const url = safeUrl(item.url);
          const domain = item.domain || domainOf(item.url);
          return (
            <li key={`${item.url}-${index}`}>
              <span className="ec-sources-index" aria-hidden="true">
                {index + 1}
              </span>
              <div className="ec-sources-body">
                {url ? (
                  <button
                    type="button"
                    className="ec-sources-link"
                    onClick={() => openExternal(url)}
                  >
                    {item.title}
                  </button>
                ) : (
                  <span className="ec-sources-link is-disabled">{item.title}</span>
                )}
                {domain ? <span className="ec-sources-domain">{domain}</span> : null}
                {item.snippet ? <div className="ec-sources-snippet">{item.snippet}</div> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
});

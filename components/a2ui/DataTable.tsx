import { useMemo, useState } from "react";
import { createComponentImplementation } from "@a2ui/react";

import { DataTableApi } from "@/lib/a2ui/apis";

type Cell = string | number;

function compare(a: Cell, b: Cell): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

export const DataTable = createComponentImplementation(DataTableApi, ({ props }) => {
  const [sort, setSort] = useState<{ index: number; dir: 1 | -1 } | null>(null);
  const [copied, setCopied] = useState(false);

  const rows = useMemo(() => {
    const base = props.rows.slice(0, 100).map((row) =>
      props.columns.map((_, index) => row[index] ?? ""),
    );
    if (!sort) return base;
    return [...base].sort((a, b) => compare(a[sort.index] ?? "", b[sort.index] ?? "") * sort.dir);
  }, [props.rows, props.columns, sort]);

  const toggleSort = (index: number) => {
    setSort((current) =>
      current?.index === index
        ? { index, dir: current.dir === 1 ? -1 : 1 }
        : { index, dir: 1 },
    );
  };

  const copyCsv = async () => {
    const escape = (value: Cell) => {
      const text = String(value);
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const lines = [props.columns.map(escape).join(",")];
    for (const row of rows) lines.push(row.map(escape).join(","));
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="ec-table">
      <div className="ec-table-head">
        <div>
          {props.title ? <div className="ec-section-title">{props.title}</div> : null}
          {props.caption ? <div className="ec-section-caption">{props.caption}</div> : null}
        </div>
        <button type="button" className="ec-ghost-button" onClick={() => void copyCsv()}>
          {copied ? "Copied" : "Copy CSV"}
        </button>
      </div>
      <div className="ec-table-scroll">
        <table>
          <thead>
            <tr>
              {props.columns.map((column, index) => (
                <th
                  key={`${column}-${index}`}
                  scope="col"
                  className={`is-${props.align?.[index] ?? (rows.some((row) => typeof row[index] === "number") ? "right" : "left")}`}
                >
                  <button type="button" onClick={() => toggleSort(index)}>
                    {column}
                    <span aria-hidden="true" className="ec-sort">
                      {sort?.index === index ? (sort.dir === 1 ? "↑" : "↓") : "↕"}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className={`is-${props.align?.[cellIndex] ?? (typeof cell === "number" ? "right" : "left")}`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

import { Icon } from "@/components/ui/Icon";
import type { PageContext } from "@/lib/types";

export function PageChip({
  page,
  loading,
  error,
  onCapture,
  onClear,
}: {
  page: PageContext | null;
  loading: boolean;
  error: string | null;
  onCapture: () => void;
  onClear: () => void;
}) {
  if (!page) {
    return (
      <div className="ec-page-chip-row">
        <button type="button" className="ec-page-chip" onClick={onCapture} disabled={loading}>
          <Icon name="page" size={14} />
          <span>{loading ? "Reading page…" : "Use this page"}</span>
        </button>
        {error ? <span className="ec-page-error">{error}</span> : null}
      </div>
    );
  }

  const label = page.selection
    ? `Selection · ${page.selection.length.toLocaleString()} chars`
    : page.title || new URL(page.url).hostname;

  return (
    <div className="ec-page-chip-row">
      <span className="ec-page-chip is-active" title={page.url}>
        <Icon name="page" size={14} />
        <span className="ec-page-chip-label">{label}</span>
        {page.tables.length ? <span className="ec-page-chip-badge">{page.tables.length} tables</span> : null}
        <button type="button" className="ec-page-chip-clear" onClick={onClear} aria-label="Remove page context">
          <Icon name="close" size={12} />
        </button>
      </span>
    </div>
  );
}

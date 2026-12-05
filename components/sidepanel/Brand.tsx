export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`ec-brand${compact ? " is-compact" : ""}`}>
      <span className="ec-brand-mark">
        <img src="/elpis.png" alt="" />
      </span>
      <span className="ec-brand-text">
        <span className="ec-brand-name">Elpis</span>
        {!compact ? <span className="ec-brand-sub">Copilot</span> : null}
      </span>
    </div>
  );
}

import type { CSSProperties, FormEvent, ReactNode } from "react";
import { isFixedPage, useCurrentPage } from "./pages";
import { IconAlert, IconSettings, IconTrash, PageIcon } from "./icons";

// Building blocks shared by every page. Visual styling lives in index.css;
// the current page's pillar colour comes through the --pillar CSS variable.

export function PageHeader({ title, subtitle, action, icon }: { title: string; subtitle?: string | undefined; action?: ReactNode; icon?: ReactNode }) {
  const page = useCurrentPage();
  const glyph = icon ?? (isFixedPage(page) ? <PageIcon page={page} /> : <IconSettings />);
  return (
    <div className="page-header">
      <div className="page-watermark" aria-hidden>
        {glyph}
      </div>
      <div className="page-header-main">
        <div className="page-icon">{glyph}</div>
        <div style={{ minWidth: 0 }}>
          <div className="page-eyebrow">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</div>
          <h1 className="page-title">{title}</h1>
          {subtitle && <div className="page-subtitle">{subtitle}</div>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Card({ title, icon, aside, children, style }: { title?: string; icon?: ReactNode; aside?: ReactNode; children: ReactNode; style?: CSSProperties }) {
  return (
    <section className="card" style={style}>
      {(title || aside) && (
        <div className="card-head">
          {title && (
            <h2 className="card-title">
              {icon}
              {title}
            </h2>
          )}
          {aside && <span className="card-aside">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="stat-grid">{children}</div>;
}

export function StatTile({ label, value, unit, hint }: { label: string; value: ReactNode; unit?: string | undefined; hint?: string | undefined }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        {unit && <span className="stat-unit">{unit}</span>}
      </div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

/** Two-column layout: a main column and a narrower side column; stacks on small screens. */
export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="columns">
      <div className="col-main">{main}</div>
      <div className="col-side">{side}</div>
    </div>
  );
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className="field" style={wide ? { gridColumn: "1 / -1" } : undefined}>
      {label}
      {children}
    </label>
  );
}

/** Form grid: fields flow into 2+ columns and the submit row spans the width. */
export function FormGrid({ children, onSubmit }: { children: ReactNode; onSubmit: (e: FormEvent<HTMLFormElement>) => void }) {
  return (
    <form onSubmit={onSubmit} className="form-grid">
      {children}
    </form>
  );
}

export function SubmitRow({ busy, label, error }: { busy: boolean; label: string; error?: string | null }) {
  return (
    <div style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
      {error && <ErrorText>{error}</ErrorText>}
      <button type="submit" disabled={busy} className="btn btn-primary btn-block">
        {busy ? "Saving…" : label}
      </button>
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="error">
      <span style={{ width: 16, height: 16, flexShrink: 0, display: "inline-flex" }}>
        <IconAlert />
      </span>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" }) {
  return <span className={tone === "accent" ? "pill pill-accent" : "pill"}>{children}</span>;
}

/** A row in an entry list: title + meta on the left, delete on the right (revealed on hover). */
export function EntryRow({ title, meta, detail, onDelete }: { title: ReactNode; meta?: ReactNode; detail?: ReactNode; onDelete?: () => void }) {
  return (
    <div className="entry">
      <div style={{ minWidth: 0 }}>
        <div className="entry-title">{title}</div>
        {meta && <div className="entry-meta">{meta}</div>}
        {detail && <div className="entry-detail">{detail}</div>}
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} className="icon-btn" aria-label="Delete entry" title="Delete">
          <IconTrash />
        </button>
      )}
    </div>
  );
}

/** Wraps an entry list so consecutive rows get dividers. */
export function EntryList({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column" }}>{children}</div>;
}

export function Loading() {
  return (
    <div className="skeleton" aria-label="Loading" role="status">
      <span />
      <span />
      <span />
    </div>
  );
}

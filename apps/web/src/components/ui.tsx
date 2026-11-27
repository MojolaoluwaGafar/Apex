import { Children, createContext, isValidElement, useContext, useId, useState } from "react";
import type { CSSProperties, FormEvent, Key, MouseEvent, ReactNode } from "react";
import { isFixedPage, useCurrentPage } from "./pages";
import { IconAlert, IconChevronDown, IconSettings, IconTrash, PageIcon } from "./icons";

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

/** Set by <EntryList> for each of its rows: whether the row is pulled open, and how deep in the deck it sits. */
type DeckSlot = { open: boolean; depth: number; index: number; toggle: () => void };
const DeckContext = createContext<DeckSlot | null>(null);

const INTERACTIVE = "a, button, input, select, textarea, label, summary";

/**
 * A logged entry: title + meta, with notes and delete in a drawer body. Inside
 * an <EntryList> it's a card in a stacked deck that slides open when picked;
 * on its own it renders open, as a plain row.
 */
export function EntryRow({ title, meta, detail, onDelete }: { title: ReactNode; meta?: ReactNode; detail?: ReactNode; onDelete?: () => void }) {
  const slot = useContext(DeckContext);
  const bodyId = useId();

  if (!slot) {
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

  const { open, depth, index, toggle } = slot;
  // The whole head toggles, except clicks that land on its own links and buttons (e.g. a run's map pill).
  const onHeadClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
    toggle();
  };
  const hasBody = Boolean(detail) || Boolean(onDelete);

  return (
    <div className={open ? "deck-card is-open" : "deck-card"} style={{ "--depth": Math.min(depth, 4), "--i": Math.min(index, 10) } as CSSProperties}>
      <div className="deck-head" onClick={onHeadClick}>
        <div className="deck-head-text">
          <div className="entry-title">{title}</div>
          {meta && <div className="entry-meta">{meta}</div>}
        </div>
        <button type="button" className="deck-toggle" onClick={toggle} aria-expanded={open} aria-controls={bodyId} aria-label={open ? "Close entry" : "Open entry"}>
          <IconChevronDown />
        </button>
      </div>
      <div className="deck-body" id={bodyId} inert={!open}>
        <div className="deck-body-inner">
          {hasBody && (
            <div className="deck-body-content">
              {detail && <div className="entry-detail">{detail}</div>}
              {onDelete && (
                <div className="deck-actions">
                  <button type="button" className="btn btn-ghost btn-sm deck-delete" onClick={onDelete}>
                    <IconTrash /> Delete
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Logged entries as a stacked deck: cards tuck under each other like folders
 * in a drawer, the newest is pulled open, and picking another slides it
 * forward while the rest close and recede. One open at a time.
 */
export function EntryList({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(isValidElement);
  // undefined = nothing picked yet, so the newest (first) is open; null = all closed.
  const [picked, setPicked] = useState<Key | null | undefined>(undefined);
  const openKey = picked === undefined ? items[0]?.key ?? null : picked;
  const openIndex = items.findIndex((el) => el.key === openKey);

  return (
    <div className="entry-deck">
      {items.map((el, i) => (
        <DeckContext.Provider
          key={el.key ?? i}
          value={{
            open: i === openIndex,
            index: i,
            depth: openIndex === -1 ? i : Math.abs(i - openIndex),
            toggle: () => setPicked(i === openIndex ? null : el.key),
          }}
        >
          {el}
        </DeckContext.Provider>
      ))}
    </div>
  );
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

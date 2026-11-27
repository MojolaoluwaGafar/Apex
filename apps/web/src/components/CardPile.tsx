import { Children, cloneElement, isValidElement, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { pileLimit } from "./pileLimit";

type CardProps = { className?: string; style?: CSSProperties };

function readOpen(id: string) {
  try {
    return localStorage.getItem(`apex.pile.${id}`) === "open";
  } catch {
    return false;
  }
}
function writeOpen(id: string, open: boolean) {
  try {
    localStorage.setItem(`apex.pile.${id}`, open ? "open" : "closed");
  } catch {
    // storage blocked: the pile just forgets
  }
}

/**
 * A card grid that piles up: once there are more cards than fit in two rows,
 * the rest stack into a fanned pile (the real cards, tilted behind a "+N"
 * face). Opening the pile deals them out into the grid from where the pile
 * sat; "Stack them" gathers them back. Remembers open/closed per `id`.
 */
export function CardPile(props: {
  id: string;
  className: string;
  /** The grid's minimum column width and gap in px (match the CSS). */
  minCol: number;
  gap: number;
  /** e.g. "areas": shown as "+3 more areas". */
  noun: string;
  /** Always last and never piled (e.g. an "add" tile). */
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const { id, className, minCol, gap, noun, trailing, children } = props;
  const items = Children.toArray(children).filter(isValidElement) as ReactElement<CardProps>[];
  const gridRef = useRef<HTMLDivElement>(null);
  const pileRect = useRef<DOMRect | null>(null);
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(() => readOpen(id));

  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width); // before first paint, so the pile doesn't flash open
    const ro = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // FLIP: dealt cards start where the pile was and spring to their own cells.
  useLayoutEffect(() => {
    const from = pileRect.current;
    if (!open || !from || !gridRef.current) return;
    pileRect.current = null;
    for (const el of gridRef.current.querySelectorAll<HTMLElement>("[data-dealt]")) {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--from-x", `${from.left - r.left}px`);
      el.style.setProperty("--from-y", `${from.top - r.top}px`);
    }
  }, [open]);

  const limit = width ? pileLimit(width, minCol, gap, items.length, Boolean(trailing)) : items.length;
  const piled = items.length > limit;
  const hidden = items.slice(limit);

  const toggle = (next: boolean, pileEl?: HTMLElement | null) => {
    if (next && pileEl) pileRect.current = pileEl.getBoundingClientRect();
    setOpen(next);
    writeOpen(id, next);
  };

  const dealt = (el: ReactElement<CardProps>, k: number) =>
    cloneElement(el, {
      className: `${el.props.className ?? ""} pile-dealt`,
      style: { ...el.props.style, "--deal": Math.min(k, 8) } as CSSProperties,
      "data-dealt": "",
    } as CardProps);

  return (
    <div ref={gridRef} className={`${className} card-pile`}>
      {piled && open ? (
        <>
          {items.slice(0, limit)}
          {hidden.map((el, k) => dealt(el, k))}
          {trailing}
          <button type="button" className="pile-fold" onClick={() => toggle(false)} aria-expanded="true">
            <span className="pile-fold-stack" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            Stack {hidden.length} back
          </button>
        </>
      ) : piled ? (
        <>
          {items.slice(0, limit)}
          <div className="pile">
            <div className="pile-ghosts" aria-hidden inert>
              {hidden.slice(0, 3).map((el, k) => (
                <div key={el.key ?? k} className="pile-ghost" style={{ "--k": k } as CSSProperties}>
                  {el}
                </div>
              ))}
            </div>
            <button
              type="button"
              className="pile-face"
              onClick={(e) => toggle(true, e.currentTarget.parentElement)}
              aria-expanded="false"
              aria-label={`Show ${hidden.length} more ${noun}`}
            >
              <span className="pile-count">+{hidden.length}</span>
              <span className="pile-noun">more {noun}</span>
            </button>
          </div>
          {trailing}
        </>
      ) : (
        <>
          {items}
          {trailing}
        </>
      )}
    </div>
  );
}

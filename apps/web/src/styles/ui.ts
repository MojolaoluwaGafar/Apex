import type { CSSProperties } from "react";

// Most styling now lives in index.css as classes (.btn, .card, .field…).
// Only the small caps label is still shared as an inline style.
export const labelCaps: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: "var(--text-3)",
  textTransform: "uppercase",
  letterSpacing: "0.08em",
};

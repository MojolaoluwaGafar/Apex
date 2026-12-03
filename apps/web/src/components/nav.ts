import type { CSSProperties } from "react";
import type { Area } from "../api/areas";
import { PAGES, areaPage, type PageId } from "./pages";

export type NavItem = {
  page: PageId;
  label: string;
  short: string;
  /** Icon key for <AreaIcon>: a fixed page id or a custom area icon. */
  icon: string;
  /** Custom areas carry their own colour; built-ins use their pillar colour. */
  color?: string;
};

const fixed = (id: (typeof PAGES)[number]["id"]): NavItem => {
  const p = PAGES.find((x) => x.id === id)!;
  return { page: p.id, label: p.label, short: p.short, icon: p.id };
};

/** Navigation in the user's order: Dashboard, visible areas, Insights. */
export function buildNav(areas: Area[]): NavItem[] {
  const areaItems: NavItem[] = areas
    .filter((a) => !a.hidden && !a.archivedAt)
    .map((a) =>
      a.kind === "BUILTIN" && a.builtinKey
        ? fixed(a.builtinKey)
        : { page: areaPage(a.id), label: a.name, short: a.name, icon: a.icon, color: a.color },
    );
  return [fixed("dashboard"), ...areaItems, fixed("insights")];
}

/** Attributes that colour an element with a page's pillar (see [data-pillar] in index.css). */
export function pillarAttrs(page: PageId, color?: string): { "data-pillar": string; style?: CSSProperties } {
  if (color) return { "data-pillar": "custom", style: { "--pillar": color } as CSSProperties };
  if (page === "areas" || page === "new-area" || page === "achievements" || page === "notifications") return { "data-pillar": "dashboard" };
  return { "data-pillar": page.startsWith("area:") ? "custom" : page };
}

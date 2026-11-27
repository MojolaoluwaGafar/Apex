import type { Area } from "../../api/areas";
import type { Aspect, Feature } from "../../api/onboarding";

// Pure helpers for the onboarding screens (D21). The server makes the actual
// changes (planOnboarding in the API); this previews them so the review step
// can say what will be hidden or created before anything happens.

/** Picked aspects in catalogue order (the order the user saw them). */
export function pickedAspects(aspects: Aspect[], picks: ReadonlySet<string>): Aspect[] {
  return aspects.filter((a) => picks.has(a.key));
}

export type Preview = {
  /** Built-in areas that will be hidden (data kept). */
  hide: string[];
  /** Hidden built-ins that come back. */
  show: string[];
  /** New custom areas, made from templates. */
  create: string[];
};

export function previewChanges(aspects: Aspect[], picks: ReadonlySet<string>, areas: Area[]): Preview {
  const picked = pickedAspects(aspects, picks);
  const wanted = new Set(picked.flatMap((a) => (a.builtin ? [a.builtin] : [])));
  const builtins = areas.filter((a) => a.kind === "BUILTIN" && a.builtinKey);
  const haveTemplates = new Set(areas.filter((a) => a.kind === "CUSTOM" && !a.archivedAt).map((a) => a.templateKey));
  const seen = new Set<string>();
  const create = picked.filter((a) => {
    if (!a.template || haveTemplates.has(a.template) || seen.has(a.template)) return false;
    seen.add(a.template);
    return true;
  });
  return {
    hide: builtins.filter((a) => !a.hidden && !wanted.has(a.builtinKey!)).map((a) => a.name),
    show: builtins.filter((a) => a.hidden && wanted.has(a.builtinKey!)).map((a) => a.name),
    create: create.map((a) => a.name),
  };
}

export function countFeatures(aspects: Aspect[]) {
  const all = aspects.flatMap((a) => a.features);
  return { built: all.filter((f) => f.status === "built").length, planned: all.filter((f) => f.status === "planned").length };
}

/**
 * Features that aren't built yet, for the aspects a user picked. A feature
 * several aspects share (the Learn tab) is one entry naming all of them.
 */
export function comingSoon(aspects: Aspect[], interests: readonly string[]): { feature: Feature; aspects: Aspect[] }[] {
  const byName = new Map<string, { feature: Feature; aspects: Aspect[] }>();
  for (const aspect of pickedAspects(aspects, new Set(interests))) {
    for (const feature of aspect.features.filter((f) => f.status === "planned")) {
      const entry = byName.get(feature.name);
      if (entry) entry.aspects.push(aspect);
      else byName.set(feature.name, { feature, aspects: [aspect] });
    }
  }
  return [...byName.values()];
}

export function togglePick(picks: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(picks);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

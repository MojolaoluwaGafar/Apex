import { useState } from "react";
import type { CSSProperties } from "react";
import { useAuth } from "../context/AuthContext";
import { useAreas } from "../context/areasContext";
import { areasApi, type Area } from "../api/areas";
import { errorMessage, useResource } from "../hooks/useResource";
import { onboardingApi } from "../api/onboarding";
import { comingSoon, pickedAspects } from "../features/onboarding/plan";
import { areaPage, type PageId } from "../components/pages";
import { pillarAttrs } from "../components/nav";
import { Card, ErrorText, Loading, PageHeader, Pill } from "../components/ui";
import { AreaIcon, IconArchive, IconArrowRight, IconChevronDown, IconChevronUp, IconEye, IconEyeOff, IconPlus, IconSparkles } from "../components/icons";

const loadOnboarding = (token: string) => onboardingApi.info(token);

/** What the user said they care about, and what Apex is still building for it (D21). */
function InterestsCard({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { data } = useResource(loadOnboarding);
  if (!data) return null;
  const picked = pickedAspects(data.aspects, new Set(data.interests));
  const upcoming = comingSoon(data.aspects, data.interests);
  return (
    <Card
      title="Your interests"
      aside={
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("onboarding")}>
          {picked.length ? "Change interests" : "Pick interests"}
        </button>
      }
    >
      {picked.length === 0 ? (
        <p className="muted-note">Tell Apex what you want to work on and it sets up an area for each, built-in or from a template.</p>
      ) : (
        <>
          <div className="interest-chips">
            {picked.map((a) => (
              <span key={a.key} className="interest-chip" {...(a.builtin ? { "data-pillar": a.builtin } : { "data-pillar": "custom", style: { "--pillar": a.color } as CSSProperties })}>
                <AreaIcon icon={a.icon} /> {a.name}
              </span>
            ))}
          </div>
          {upcoming.length > 0 && (
            <>
              <div className="section-title" style={{ marginTop: 18 }}>Coming soon for you</div>
              <ul className="upcoming-list">
                {upcoming.map(({ aspects, feature }) => (
                  <li key={feature.name}>
                    <IconSparkles />
                    <div>
                      <div className="feature-name">
                        {feature.name} <span className="feature-status">{aspects.map((a) => a.name).join(" · ")}</span>
                      </div>
                      <div className="feature-detail">{feature.detail}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Card>
  );
}

/** Show/hide built-in areas, reorder everything, open or archive custom areas. */
export function ManageAreasPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { token } = useAuth();
  const { areas, isLoading, error, reload } = useAreas();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const run = async (key: string, action: () => Promise<unknown>) => {
    if (!token) return;
    setBusy(key);
    setActionError(null);
    try {
      await action();
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const move = (index: number, delta: number) => {
    const ids = areas.map((a) => a.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    void run(`move-${index}`, () => areasApi.reorder(token!, ids));
  };

  const toggleHidden = (area: Area) => run(`hide-${area.id}`, () => areasApi.update(token!, area.id, { hidden: !area.hidden }));

  const archive = (area: Area) => {
    if (!window.confirm(`Archive "${area.name}"? It disappears from Apex, but its history is kept.`)) return;
    void run(`archive-${area.id}`, () => areasApi.archive(token!, area.id));
  };

  const open = (area: Area) => onNavigate(area.kind === "BUILTIN" && area.builtinKey ? area.builtinKey : areaPage(area.id));
  const visibleCount = areas.filter((a) => !a.hidden).length;

  return (
    <>
      <PageHeader
        title="Your areas"
        subtitle="The parts of your life Apex tracks. Reorder them, hide built-ins you don't use, or add new ones."
        action={
          <button type="button" className="btn btn-accent" onClick={() => onNavigate("new-area")}>
            <IconPlus /> Add an area
          </button>
        }
      />
      {(error || actionError) && <ErrorText>{actionError ?? error}</ErrorText>}

      <Card title="Areas" aside={`${visibleCount} shown · ${areas.length - visibleCount} hidden`}>
        {isLoading && areas.length === 0 && <Loading />}
        <ul className="area-list">
          {areas.map((area, i) => {
            const page = area.kind === "BUILTIN" && area.builtinKey ? area.builtinKey : areaPage(area.id);
            return (
              <li key={area.id} className={area.hidden ? "area-row is-hidden" : "area-row"} {...pillarAttrs(page, area.kind === "CUSTOM" ? area.color : undefined)}>
                <div className="area-order">
                  <button type="button" className="icon-btn icon-btn-plain" onClick={() => move(i, -1)} disabled={i === 0 || busy !== null} aria-label={`Move ${area.name} up`}>
                    <IconChevronUp />
                  </button>
                  <button type="button" className="icon-btn icon-btn-plain" onClick={() => move(i, 1)} disabled={i === areas.length - 1 || busy !== null} aria-label={`Move ${area.name} down`}>
                    <IconChevronDown />
                  </button>
                </div>
                <span className="nav-icon">
                  <AreaIcon icon={area.icon} />
                </span>
                <div className="area-row-main">
                  <div className="area-row-name">
                    {area.name} {area.kind === "BUILTIN" ? <Pill>BUILT-IN</Pill> : null}
                    {area.hidden && <Pill>HIDDEN</Pill>}
                  </div>
                  <div className="area-row-meta">
                    {area.kind === "BUILTIN"
                      ? "Specialised tracking built into Apex"
                      : area.purpose || `${area.metrics.length} metric${area.metrics.length === 1 ? "" : "s"}: ${area.metrics.map((m) => m.name).join(", ")}`}
                  </div>
                </div>
                <div className="area-row-actions">
                  {area.kind === "BUILTIN" ? (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggleHidden(area)} disabled={busy !== null}>
                      {area.hidden ? <IconEye /> : <IconEyeOff />}
                      {area.hidden ? "Show" : "Hide"}
                    </button>
                  ) : (
                    <button type="button" className="icon-btn" onClick={() => archive(area)} disabled={busy !== null} aria-label={`Archive ${area.name}`} title="Archive">
                      <IconArchive />
                    </button>
                  )}
                  {!area.hidden && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => open(area)}>
                      Open <IconArrowRight />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="muted-note">Hiding a built-in area removes it from navigation, the dashboard and the coach. Its data is kept, and showing it again brings everything back.</p>
      </Card>

      <InterestsCard onNavigate={onNavigate} />
    </>
  );
}

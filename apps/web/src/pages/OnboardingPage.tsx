import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { useAuth } from "../context/AuthContext";
import { useAreas } from "../context/areasContext";
import { onboardingApi, type Aspect } from "../api/onboarding";
import { errorMessage, useResource } from "../hooks/useResource";
import { Brand } from "../components/AppLayout";
import { ErrorText, Loading } from "../components/ui";
import { AreaIcon, IconArrowRight, IconCheck, IconSparkles } from "../components/icons";
import { countFeatures, pickedAspects, previewChanges, togglePick } from "../features/onboarding/plan";

const loadInfo = (token: string) => onboardingApi.info(token);

/** Built-ins use their theme-tuned pillar colour; template aspects carry their own. */
function aspectAttrs(a: Aspect): { "data-pillar": string; style?: CSSProperties } {
  return a.builtin ? { "data-pillar": a.builtin } : { "data-pillar": "custom", style: { "--pillar": a.color } as CSSProperties };
}

function AspectCard({ aspect, picked, onToggle }: { aspect: Aspect; picked: boolean; onToggle: () => void }) {
  const ready = aspect.features.filter((f) => f.status === "built").length;
  return (
    <button type="button" className={picked ? "aspect-card is-picked" : "aspect-card"} aria-pressed={picked} onClick={onToggle} {...aspectAttrs(aspect)}>
      <span className="aspect-check" aria-hidden>
        <IconCheck />
      </span>
      <span className="nav-icon">
        <AreaIcon icon={aspect.icon} />
      </span>
      <span className="aspect-name">{aspect.name}</span>
      <span className="aspect-blurb">{aspect.blurb}</span>
      <span className="aspect-meta">
        {aspect.builtin ? "Built into Apex" : "Your own area, from a template"} · {ready} ready
      </span>
    </button>
  );
}

function AspectPlan({ aspect }: { aspect: Aspect }) {
  return (
    <section className="aspect-plan" {...aspectAttrs(aspect)}>
      <header>
        <span className="nav-icon">
          <AreaIcon icon={aspect.icon} />
        </span>
        <div>
          <h3>{aspect.name}</h3>
          <div className="aspect-meta">{aspect.builtin ? "Built into Apex" : "Your own area, from a template"}</div>
        </div>
      </header>
      <ul>
        {aspect.features.map((f) => (
          <li key={f.name} className={f.status === "built" ? "is-built" : "is-planned"}>
            <span className="feature-mark" aria-hidden>
              {f.status === "built" ? <IconCheck /> : <IconSparkles />}
            </span>
            <div>
              <div className="feature-name">
                {f.name} <span className="feature-status">{f.status === "built" ? "Ready" : "Coming soon"}</span>
              </div>
              <div className="feature-detail">{f.detail}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Full-screen onboarding (D21): pick life aspects, then review what Apex has
 * for each, built or still to come, before anything changes.
 */
export function OnboardingPage({ redo, onDone }: { redo: boolean; onDone: () => void }) {
  const { token, user, updateUser } = useAuth();
  const { areas, reload } = useAreas();
  const { data, error, isLoading } = useResource(loadInfo);
  const [picksState, setPicks] = useState<Set<string> | null>(null);
  const [step, setStep] = useState<"pick" | "review">("pick");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // A rerun starts from the previous picks; a first run starts empty.
  const picks = useMemo(() => picksState ?? new Set(data?.interests ?? []), [picksState, data]);
  const aspects = useMemo(() => data?.aspects ?? [], [data]);
  const picked = useMemo(() => pickedAspects(aspects, picks), [aspects, picks]);
  const preview = useMemo(() => previewChanges(aspects, picks, areas), [aspects, picks, areas]);
  const totals = countFeatures(picked);

  const go = (next: "pick" | "review") => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const finish = async (action: "apply" | "skip") => {
    if (!token) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = action === "apply" ? await onboardingApi.apply(token, [...picks]) : await onboardingApi.skip(token);
      await reload();
      updateUser(result.user);
      onDone();
    } catch (err) {
      setActionError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="onboarding">
      <header className="onboarding-top">
        <Brand />
        <span className="onboarding-step">Step {step === "pick" ? 1 : 2} of 2</span>
        {redo ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onDone} disabled={busy}>
            Cancel
          </button>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void finish("skip")} disabled={busy}>
            Skip for now
          </button>
        )}
      </header>

      <main className="onboarding-main">
        {(error || actionError) && <ErrorText>{actionError ?? error}</ErrorText>}
        {isLoading && !data && <Loading />}

        {data && step === "pick" && (
          <>
            <div className="onboarding-intro">
              <div className="page-eyebrow">{redo ? "Your interests" : `Welcome, ${user?.firstName ?? "there"}`}</div>
              <h1>What do you want to get better at?</h1>
              <p>Pick as many as you like. Apex sets up a space for each one, and you can change this any time from Manage areas.</p>
            </div>
            <div className="aspect-grid">
              {aspects.map((a) => (
                <AspectCard key={a.key} aspect={a} picked={picks.has(a.key)} onToggle={() => setPicks(togglePick(picks, a.key))} />
              ))}
            </div>
          </>
        )}

        {data && step === "review" && (
          <>
            <div className="onboarding-intro">
              <div className="page-eyebrow">Your Apex</div>
              <h1>Here's what you get</h1>
              <p>
                {totals.built} feature{totals.built === 1 ? "" : "s"} ready today, {totals.planned} on the way. Anything marked coming soon stays on your list in Manage areas.
              </p>
            </div>

            <div className="aspect-plans">
              {picked.map((a) => (
                <AspectPlan key={a.key} aspect={a} />
              ))}
            </div>

            {(preview.create.length > 0 || preview.hide.length > 0 || preview.show.length > 0) && (
              <div className="onboarding-changes">
                <h2>What changes</h2>
                <ul>
                  {preview.create.length > 0 && (
                    <li>
                      <strong>New areas:</strong> {preview.create.join(", ")}. Each starts with its template's metrics and targets, which you can edit.
                    </li>
                  )}
                  {preview.show.length > 0 && (
                    <li>
                      <strong>Shown again:</strong> {preview.show.join(", ")}.
                    </li>
                  )}
                  {preview.hide.length > 0 && (
                    <li>
                      <strong>Hidden:</strong> {preview.hide.join(", ")}. Nothing is deleted; show them again any time.
                    </li>
                  )}
                </ul>
              </div>
            )}
          </>
        )}
      </main>

      {data && (
        <footer className="onboarding-bar">
          {step === "pick" ? (
            <>
              <span className="onboarding-count">{picks.size === 0 ? "Pick at least one" : `${picks.size} picked`}</span>
              <button type="button" className="btn btn-accent" disabled={picks.size === 0} onClick={() => go("review")}>
                Continue <IconArrowRight />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => go("pick")} disabled={busy}>
                Back
              </button>
              <button type="button" className="btn btn-accent" onClick={() => void finish("apply")} disabled={busy}>
                {busy ? "Setting up…" : redo ? "Save changes" : "Start using Apex"} <IconArrowRight />
              </button>
            </>
          )}
        </footer>
      )}
    </div>
  );
}

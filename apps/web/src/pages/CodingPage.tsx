import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { codingApi } from "../api/modules";
import { errorMessage, useResource } from "../hooks/useResource";
import { Card, Columns, Empty, EntryList, EntryRow, ErrorText, Field, FormGrid, Loading, PageHeader, StatGrid, StatTile, SubmitRow } from "../components/ui";
import { formatDay, optionalNumber, optionalText, todayInput } from "../utils/format";
import { colors } from "../styles/tokens";
import { LearningResources } from "../features/coding/LearningResources";
import { JobSearchCard } from "./JobsPage";
import type { PageId } from "../components/pages";

const loadSessions = (token: string) => codingApi.list(token);
const loadStats = (token: string) => codingApi.stats(token);

const emptyForm = { date: todayInput(), hours: "", project: "", commits: "", featuresCompleted: "", bugsFixed: "", concepts: "", notes: "" };

export function CodingPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { token } = useAuth();
  const sessions = useResource(loadSessions);
  const stats = useResource(loadStats);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const set = (key: keyof typeof emptyForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const refresh = () => Promise.all([sessions.reload(), stats.reload()]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    const hours = optionalNumber(form.hours);
    if (!hours || hours <= 0) return setFormError("Enter how many hours you coded.");
    const numbers = Object.fromEntries(
      (["commits", "featuresCompleted", "bugsFixed"] as const).map((k) => [k, optionalNumber(form[k])] as const).filter(([, v]) => v !== undefined),
    );
    const texts = Object.fromEntries(
      (["project", "concepts", "notes"] as const).map((k) => [k, optionalText(form[k])] as const).filter(([, v]) => v !== undefined),
    );

    setBusy(true);
    setFormError(null);
    try {
      await codingApi.create(token, { date: form.date, hours, ...numbers, ...texts });
      setForm({ ...emptyForm, date: form.date, project: form.project });
      await refresh();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token || !window.confirm("Delete this session?")) return;
    await codingApi.remove(token, id);
    await refresh();
  };

  const s = stats.data;
  const maxProjectHours = Math.max(1, ...(s?.topProjects.map((p) => p.hours) ?? [1]));

  return (
    <>
      <PageHeader title="Coding & career" subtitle="Hours, output and what you're learning." />

      <StatGrid>
        <StatTile label="This week" value={s?.weekHours ?? 0} unit="hrs" hint={s ? `${s.weekCommits} commits` : undefined} />
        <StatTile label="All time" value={s?.totalHours ?? 0} unit="hrs" hint={s ? `${s.totalSessions} sessions` : undefined} />
        <StatTile label="Features shipped" value={s?.featuresCompleted ?? 0} />
        <StatTile label="Bugs fixed" value={s?.bugsFixed ?? 0} />
        <StatTile label="Commits" value={s?.commits ?? 0} />
      </StatGrid>

      <Columns
        main={
          <Card title="Sessions">
            {sessions.isLoading && !sessions.data && <Loading />}
            {sessions.error && <ErrorText>{sessions.error}</ErrorText>}
            {sessions.data?.length === 0 && <Empty>No coding sessions yet.</Empty>}
            <EntryList>
            {sessions.data?.map((c) => (
              <EntryRow
                key={c.id}
                title={`${c.hours} h${c.project ? ` on ${c.project}` : ""}`}
                meta={[
                  formatDay(c.date),
                  c.commits ? `${c.commits} commits` : null,
                  c.featuresCompleted ? `${c.featuresCompleted} features` : null,
                  c.bugsFixed ? `${c.bugsFixed} bugs fixed` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                detail={[c.concepts ? `Learned: ${c.concepts}` : null, c.notes].filter(Boolean).join("\n") || null}
                onDelete={() => handleDelete(c.id)}
              />
            ))}
            </EntryList>
          </Card>
        }
        side={
          <>
            <JobSearchCard onOpen={() => onNavigate("jobs")} />
            <Card title="Log a session">
              <FormGrid onSubmit={handleSubmit}>
                <Field label="Date">
                  <input type="date" required value={form.date} onChange={set("date")} />
                </Field>
                <Field label="Hours">
                  <input type="number" step="0.25" min="0" required value={form.hours} onChange={set("hours")} placeholder="2" />
                </Field>
                <Field label="Project" wide>
                  <input type="text" value={form.project} onChange={set("project")} placeholder="Apex" />
                </Field>
                <Field label="Commits">
                  <input type="number" min="0" value={form.commits} onChange={set("commits")} />
                </Field>
                <Field label="Features done">
                  <input type="number" min="0" value={form.featuresCompleted} onChange={set("featuresCompleted")} />
                </Field>
                <Field label="Bugs fixed">
                  <input type="number" min="0" value={form.bugsFixed} onChange={set("bugsFixed")} />
                </Field>
                <Field label="Concepts learned" wide>
                  <input type="text" value={form.concepts} onChange={set("concepts")} placeholder="Prisma relations, React context" />
                </Field>
                <Field label="Notes" wide>
                  <textarea rows={2} value={form.notes} onChange={set("notes")} />
                </Field>
                <SubmitRow busy={busy} label="Save session" error={formError} />
              </FormGrid>
            </Card>
            <Card title="Top projects" aside="By hours">
              {s?.topProjects.length === 0 && <Empty>Add a project name to sessions to see this.</Empty>}
              {s?.topProjects.map((p) => (
                <div key={p.project} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ fontWeight: 600 }}>{p.project}</span>
                    <span style={{ color: colors.textSecondary }}>{p.hours} h</span>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${(p.hours / maxProjectHours) * 100}%` }} />
                  </div>
                </div>
              ))}
            </Card>
          </>
        }
      />

      <LearningResources />
    </>
  );
}

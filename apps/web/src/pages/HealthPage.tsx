import { useCallback, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import { DOCUMENT_TYPE_LABEL, VITALS, formatVital, healthApi, type Appointment, type DocumentType, type Medication, type VitalType } from "../api/health";
import { errorMessage, useResource } from "../hooks/useResource";
import { Card, Columns, Empty, EntryList, EntryRow, ErrorText, Field, FormGrid, Loading, PageHeader, StatGrid, StatTile, SubmitRow } from "../components/ui";
import { IconCheck, IconInfo, IconPlus } from "../components/icons";
import { formatDay, optionalText, todayInput } from "../utils/format";

const loadSummary = (t: string) => healthApi.summary(t);
const loadMeds = (t: string) => healthApi.medications.list(t);
const loadSymptoms = (t: string) => healthApi.symptoms.list(t);
const loadVitals = (t: string) => healthApi.vitals.list(t);
const loadDocuments = (t: string) => healthApi.documents.list(t);

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** "now" as a value for <input type="datetime-local">, in local time. */
const localNow = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

/** A card whose add-form opens from the header. */
function AddableCard({ title, addLabel, form, children }: { title: string; addLabel: string; form: (close: () => void) => ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Card
      title={title}
      aside={
        <button type="button" className="link" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Close" : addLabel}
        </button>
      }
    >
      {open && <div className="addable-form">{form(() => setOpen(false))}</div>}
      {children}
    </Card>
  );
}

export function HealthPage() {
  const summary = useResource(loadSummary);
  const s = summary.data;
  const bp = s?.latestVitals.find((v) => v.type === "BLOOD_PRESSURE");
  const hr = s?.latestVitals.find((v) => v.type === "HEART_RATE");

  return (
    <>
      <PageHeader title="Health" subtitle="Medications, symptoms, vitals, appointments and records, in one private place." />

      <div className="notice" role="note">
        <IconInfo />
        <div>
          <strong>A personal log, not medical advice.</strong> Apex isn&apos;t connected to any doctor, clinic or pharmacy, and won&apos;t tell you what a reading means. In an emergency, call your local emergency number.
        </div>
      </div>

      <StatGrid>
        <StatTile label="Doses today" value={s ? `${s.medsToday.taken}/${s.medsToday.due}` : "–"} hint={s?.medsToday.active ? `${s.medsToday.active} active medication${s.medsToday.active === 1 ? "" : "s"}` : "No medications"} />
        <StatTile label="Next appointment" value={s?.nextAppointment ? formatDay(s.nextAppointment.startsAt, { month: "short", day: "numeric" }) : "–"} hint={s?.nextAppointment?.title ?? "Nothing booked"} />
        <StatTile label="Blood pressure" value={bp ? `${bp.value}/${bp.value2}` : "–"} unit={bp ? "mmHg" : undefined} hint={bp ? formatDay(bp.measuredAt) : hr ? `Heart rate ${formatVital(hr)}` : "No readings"} />
        <StatTile label="Symptoms" value={s?.symptoms7d.entries ?? "–"} unit={s ? "logged" : undefined} hint={s?.symptoms7d.top.length ? s.symptoms7d.top.map((t) => t.name).join(", ") : "Last 7 days"} />
      </StatGrid>

      <Columns
        main={
          <>
            <MedicationsCard onChange={summary.reload} />
            <SymptomsCard onChange={summary.reload} />
            <VitalsCard onChange={summary.reload} />
          </>
        }
        side={
          <>
            <AppointmentsCard onChange={summary.reload} />
            <DocumentsCard />
          </>
        }
      />
    </>
  );
}

// ── Medications ──────────────────────────────────────────────────────

function MedicationsCard({ onChange }: { onChange: () => Promise<void> }) {
  const { token } = useAuth();
  const meds = useResource(loadMeds);
  const refresh = () => Promise.all([meds.reload(), onChange()]);

  const take = async (m: Medication) => {
    if (!token) return;
    await healthApi.medications.logDose(token, m.id);
    await refresh();
  };
  const undo = async (m: Medication) => {
    const last = m.today.doses.at(-1);
    if (!token || !last) return;
    await healthApi.medications.removeDose(token, last.id);
    await refresh();
  };
  const stop = async (m: Medication) => {
    if (!token || !window.confirm(`Stop tracking ${m.name}? Its history is kept.`)) return;
    await healthApi.medications.update(token, m.id, { archived: true });
    await refresh();
  };

  return (
    <AddableCard title="Medications" addLabel="Add" form={(close) => <MedicationForm onDone={async () => { close(); await refresh(); }} />}>
      {meds.isLoading && !meds.data && <Loading />}
      {meds.error && <ErrorText>{meds.error}</ErrorText>}
      {meds.data?.length === 0 && <Empty>Add anything you take regularly or as needed: prescriptions, supplements, inhalers.</Empty>}
      <div className="med-list">
        {meds.data?.map((m) => {
          const done = m.today.due > 0 && m.today.taken >= m.today.due;
          return (
            <div key={m.id} className={done ? "med is-done" : "med"}>
              <div className="med-main">
                <div className="med-name">
                  {m.name} {m.dosage && <span className="med-dose">{m.dosage}</span>}
                </div>
                <div className="entry-meta">
                  {[m.timesPerDay === 0 ? "As needed" : `${m.timesPerDay}× a day`, m.instructions, m.adherence7d.ratio !== null ? `${Math.round(m.adherence7d.ratio * 100)}% taken this week` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                {m.timesPerDay > 0 && (
                  <div className="dose-dots" aria-label={`${m.today.taken} of ${m.today.due} doses today`}>
                    {Array.from({ length: m.today.due }, (_, i) => (
                      <span key={i} className={i < m.today.taken ? "dot on" : "dot"} />
                    ))}
                  </div>
                )}
              </div>
              <div className="med-actions">
                {m.today.doses.length > 0 && (
                  <button type="button" className="link" onClick={() => void undo(m)}>
                    Undo
                  </button>
                )}
                <button type="button" className={done ? "btn btn-secondary" : "btn btn-accent"} onClick={() => void take(m)}>
                  {done ? <IconCheck /> : <IconPlus />} {m.timesPerDay === 0 ? "Took one" : done ? "All done" : "Taken"}
                </button>
                <button type="button" className="link" onClick={() => void stop(m)}>
                  Stop
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </AddableCard>
  );
}

function MedicationForm({ onDone }: { onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ name: "", dosage: "", timesPerDay: "1", instructions: "", startDate: todayInput(), endDate: "", prescriber: "" });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    const opt = (k: "dosage" | "instructions" | "endDate" | "prescriber") => (optionalText(form[k]) ? { [k]: optionalText(form[k]) } : {});
    const ok = await run(() =>
      healthApi.medications.create(token, { name: form.name, timesPerDay: Number(form.timesPerDay), startDate: form.startDate, ...opt("dosage"), ...opt("instructions"), ...opt("endDate"), ...opt("prescriber") }),
    );
    if (ok) await onDone();
  };
  return (
    <FormGrid onSubmit={submit}>
      <Field label="Name"><input required value={form.name} onChange={set("name")} placeholder="e.g. Amoxicillin" maxLength={100} /></Field>
      <Field label="Dose"><input value={form.dosage} onChange={set("dosage")} placeholder="e.g. 500 mg" maxLength={60} /></Field>
      <Field label="How often">
        <select value={form.timesPerDay} onChange={set("timesPerDay")}>
          <option value="0">As needed</option>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>{n}× a day</option>
          ))}
        </select>
      </Field>
      <Field label="Instructions"><input value={form.instructions} onChange={set("instructions")} placeholder="e.g. with food" maxLength={300} /></Field>
      <Field label="Started"><input type="date" value={form.startDate} onChange={set("startDate")} /></Field>
      <Field label="Ends (optional)"><input type="date" value={form.endDate} min={form.startDate} onChange={set("endDate")} /></Field>
      <Field label="Prescribed by (optional)" wide><input value={form.prescriber} onChange={set("prescriber")} maxLength={100} /></Field>
      <SubmitRow busy={busy} label="Add medication" error={error} />
    </FormGrid>
  );
}

// ── Symptoms ─────────────────────────────────────────────────────────

function SymptomsCard({ onChange }: { onChange: () => Promise<void> }) {
  const { token } = useAuth();
  const symptoms = useResource(loadSymptoms);
  const [form, setForm] = useState({ name: "", severity: "", date: todayInput(), notes: "" });
  const { busy, error, setError, run } = useAction();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    if (!form.severity) return setError("How bad is it, from 1 to 10?");
    const notes = optionalText(form.notes);
    const ok = await run(() => healthApi.symptoms.create(token, { name: form.name.trim(), severity: Number(form.severity), date: form.date, ...(notes ? { notes } : {}) }));
    if (ok) {
      setForm({ ...form, name: "", severity: "", notes: "" });
      await Promise.all([symptoms.reload(), onChange()]);
    }
  };
  const remove = async (id: string) => {
    if (!token || !window.confirm("Delete this entry?")) return;
    await healthApi.symptoms.remove(token, id);
    await Promise.all([symptoms.reload(), onChange()]);
  };

  return (
    <Card title="Symptoms" aside="Useful to show a doctor">
      <FormGrid onSubmit={submit}>
        <Field label="Symptom"><input required list="symptom-list" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Headache" maxLength={80} /></Field>
        <datalist id="symptom-list">
          {[...new Set((symptoms.data ?? []).map((x) => x.name))].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <Field label="Severity (1–10)">
          <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
            <option value="">Choose…</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}{n === 1 ? " · barely" : n === 5 ? " · moderate" : n === 10 ? " · worst" : ""}</option>
            ))}
          </select>
        </Field>
        <Field label="Date"><input type="date" value={form.date} max={todayInput()} onChange={(e) => setForm({ ...form, date: e.target.value || todayInput() })} /></Field>
        <Field label="Notes"><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Triggers, what helped…" maxLength={1000} /></Field>
        <SubmitRow busy={busy} label="Log symptom" error={error} />
      </FormGrid>
      {symptoms.data?.length === 0 && <Empty>Nothing logged. Good.</Empty>}
      <EntryList>
        {symptoms.data?.slice(0, 15).map((x) => (
          <EntryRow key={x.id} title={`${x.name} · ${x.severity}/10`} meta={formatDay(x.date)} detail={x.notes} onDelete={() => void remove(x.id)} />
        ))}
      </EntryList>
    </Card>
  );
}

// ── Vitals ───────────────────────────────────────────────────────────

function VitalsCard({ onChange }: { onChange: () => Promise<void> }) {
  const { token } = useAuth();
  const vitals = useResource(loadVitals);
  const [type, setType] = useState<VitalType>("BLOOD_PRESSURE");
  const [form, setForm] = useState({ value: "", value2: "", unit: VITALS.BLOOD_PRESSURE.units[0]!, at: localNow() });
  const { busy, error, setError, run } = useAction();
  const spec = VITALS[type];

  const pickType = (t: VitalType) => {
    setType(t);
    setForm({ ...form, value: "", value2: "", unit: VITALS[t].units[0]! });
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    const value = Number(form.value);
    const value2 = spec.pair ? Number(form.value2) : undefined;
    if (!form.value || Number.isNaN(value) || (spec.pair && (!form.value2 || Number.isNaN(value2)))) return setError(spec.pair ? "Enter both numbers, e.g. 120 and 80." : "Enter a number.");
    const ok = await run(() =>
      healthApi.vitals.create(token, { type, value, ...(value2 !== undefined ? { value2 } : {}), unit: form.unit, measuredAt: new Date(form.at).toISOString() }),
    );
    if (ok) {
      setForm({ ...form, value: "", value2: "", at: localNow() });
      await Promise.all([vitals.reload(), onChange()]);
    }
  };
  const remove = async (id: string) => {
    if (!token || !window.confirm("Delete this reading?")) return;
    await healthApi.vitals.remove(token, id);
    await Promise.all([vitals.reload(), onChange()]);
  };

  return (
    <Card title="Vitals">
      <FormGrid onSubmit={submit}>
        <Field label="Measurement">
          <select value={type} onChange={(e) => pickType(e.target.value as VitalType)}>
            {Object.entries(VITALS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </Field>
        <Field label={spec.pair ? "Reading (top / bottom)" : "Reading"} wide>
          <div className="vital-inputs">
            <input inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder={spec.pair ? "120" : ""} aria-label={spec.pair ? "Systolic" : spec.label} />
            {spec.pair && (
              <>
                <span aria-hidden>/</span>
                <input inputMode="decimal" value={form.value2} onChange={(e) => setForm({ ...form, value2: e.target.value })} placeholder="80" aria-label="Diastolic" />
              </>
            )}
            {spec.units.length > 1 ? (
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} aria-label="Unit" style={{ width: "auto" }}>
                {spec.units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            ) : (
              <span className="unit-label">{form.unit}</span>
            )}
          </div>
        </Field>
        <Field label="When" wide><input type="datetime-local" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value || localNow() })} /></Field>
        <SubmitRow busy={busy} label="Save reading" error={error} />
      </FormGrid>
      {vitals.data?.length === 0 && <Empty>No readings yet. Blood pressure from a home monitor or a pharmacy check is a good start.</Empty>}
      <EntryList>
        {vitals.data?.slice(0, 15).map((v) => (
          <EntryRow key={v.id} title={`${VITALS[v.type].label} · ${formatVital(v)}`} meta={formatWhen(v.measuredAt)} detail={v.notes} onDelete={() => void remove(v.id)} />
        ))}
      </EntryList>
    </Card>
  );
}

// ── Appointments ─────────────────────────────────────────────────────

function AppointmentsCard({ onChange }: { onChange: () => Promise<void> }) {
  const { token } = useAuth();
  // The API splits on the server clock, so render stays pure.
  const upcomingRes = useResource(useCallback((t: string) => healthApi.appointments.list(t, "?when=upcoming"), []));
  const pastRes = useResource(useCallback((t: string) => healthApi.appointments.list(t, "?when=past"), []));
  const refresh = () => Promise.all([upcomingRes.reload(), pastRes.reload(), onChange()]);
  const upcoming = upcomingRes.data ?? [];
  const past = [...(pastRes.data ?? [])].reverse().slice(0, 5);

  const setStatus = async (a: Appointment, status: Appointment["status"]) => {
    if (!token) return;
    await healthApi.appointments.update(token, a.id, { status });
    await refresh();
  };
  const remove = async (a: Appointment) => {
    if (!token || !window.confirm(`Delete "${a.title}"?`)) return;
    await healthApi.appointments.remove(token, a.id);
    await refresh();
  };

  return (
    <AddableCard title="Appointments" addLabel="Add" form={(close) => <AppointmentForm onDone={async () => { close(); await refresh(); }} />}>
      {upcomingRes.data && upcoming.length === 0 && <Empty>Nothing booked. Add appointments here to keep them in one place.</Empty>}
      <EntryList>
        {upcoming.map((a) => (
          <EntryRow
            key={a.id}
            title={a.title}
            meta={[formatWhen(a.startsAt), a.providerName, a.location].filter(Boolean).join(" · ")}
            detail={
              <span style={{ display: "flex", gap: 12 }}>
                <button type="button" className="link" onClick={() => void setStatus(a, "COMPLETED")}>Mark done</button>
                <button type="button" className="link" onClick={() => void setStatus(a, "CANCELLED")}>Cancelled</button>
              </span>
            }
            onDelete={() => void remove(a)}
          />
        ))}
      </EntryList>
      {past.length > 0 && (
        <>
          <div className="sub-label">Past</div>
          <EntryList>
            {past.map((a) => (
              <EntryRow key={a.id} title={a.title} meta={[formatDay(a.startsAt), a.status === "SCHEDULED" ? "not marked" : a.status.toLowerCase()].join(" · ")} onDelete={() => void remove(a)} />
            ))}
          </EntryList>
        </>
      )}
    </AddableCard>
  );
}

function AppointmentForm({ onDone }: { onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ title: "", providerName: "", location: "", at: "", notes: "" });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    const opt = (k: "providerName" | "location" | "notes") => (optionalText(form[k]) ? { [k]: optionalText(form[k]) } : {});
    const ok = await run(() => healthApi.appointments.create(token, { title: form.title, startsAt: new Date(form.at).toISOString(), ...opt("providerName"), ...opt("location"), ...opt("notes") }));
    if (ok) await onDone();
  };
  return (
    <FormGrid onSubmit={submit}>
      <Field label="What" wide><input required value={form.title} onChange={set("title")} placeholder="e.g. Dentist check-up" maxLength={120} /></Field>
      <Field label="When" wide><input required type="datetime-local" value={form.at} onChange={set("at")} /></Field>
      <Field label="With"><input value={form.providerName} onChange={set("providerName")} placeholder="Doctor or clinic" maxLength={120} /></Field>
      <Field label="Where"><input value={form.location} onChange={set("location")} maxLength={200} /></Field>
      <SubmitRow busy={busy} label="Add appointment" error={error} />
    </FormGrid>
  );
}

// ── Documents ────────────────────────────────────────────────────────

function DocumentsCard() {
  const { token } = useAuth();
  const docs = useResource(loadDocuments);
  const remove = async (id: string) => {
    if (!token || !window.confirm("Delete this record?")) return;
    await healthApi.documents.remove(token, id);
    await docs.reload();
  };
  return (
    <AddableCard title="Documents" addLabel="Add" form={(close) => <DocumentForm onDone={async () => { close(); await docs.reload(); }} />}>
      <p className="muted-note">Apex keeps the details and a link, not the file itself. Keep the original wherever you already store it safely.</p>
      {docs.data?.length === 0 && <Empty>Lab results, prescriptions, vaccination records…</Empty>}
      <EntryList>
        {docs.data?.map((d) => (
          <EntryRow
            key={d.id}
            title={d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a> : d.title}
            meta={[DOCUMENT_TYPE_LABEL[d.type], formatDay(d.date), d.issuer].filter(Boolean).join(" · ")}
            detail={d.notes}
            onDelete={() => void remove(d.id)}
          />
        ))}
      </EntryList>
    </AddableCard>
  );
}

function DocumentForm({ onDone }: { onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ title: "", type: "LAB_RESULT" as DocumentType, date: todayInput(), issuer: "", url: "", notes: "" });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    const opt = (k: "issuer" | "url" | "notes") => (optionalText(form[k]) ? { [k]: optionalText(form[k]) } : {});
    const ok = await run(() => healthApi.documents.create(token, { title: form.title, type: form.type, date: form.date, ...opt("issuer"), ...opt("url"), ...opt("notes") }));
    if (ok) await onDone();
  };
  return (
    <FormGrid onSubmit={submit}>
      <Field label="Title" wide><input required value={form.title} onChange={set("title")} placeholder="e.g. Full blood count" maxLength={120} /></Field>
      <Field label="Type">
        <select value={form.type} onChange={set("type")}>
          {Object.entries(DOCUMENT_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </Field>
      <Field label="Date"><input type="date" value={form.date} onChange={set("date")} /></Field>
      <Field label="From"><input value={form.issuer} onChange={set("issuer")} placeholder="Lab, hospital…" maxLength={120} /></Field>
      <Field label="Link (optional)"><input type="url" value={form.url} onChange={set("url")} placeholder="https://…" /></Field>
      <SubmitRow busy={busy} label="Add record" error={error} />
    </FormGrid>
  );
}

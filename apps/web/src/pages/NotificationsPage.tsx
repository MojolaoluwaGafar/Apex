import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/notificationsContext";
import { KINDS, notificationsApi, type Kind, type Prefs, type Reminder } from "../api/notifications";
import { isPageId, type PageId } from "../components/pages";
import { Card, Columns, Empty, ErrorText, Field, Loading, PageHeader } from "../components/ui";
import { IconArrowRight, IconBell, IconSettings, IconX } from "../components/icons";
import { canScheduleOnDevice, deviceStatus, requestDevicePermission, syncDeviceReminders, type DeviceStatus } from "../features/notifications/device";
import { planNotifications } from "../features/notifications/plan";

const KIND_LABELS: Record<Kind, string> = {
  meds: "Medication doses",
  tasks: "Tasks that are due",
  habits: "Habits left in the evening",
  interviews: "Interviews",
  appointments: "Appointments",
  budgets: "Budgets near their limit",
  savings: "Savings auto-save reminders",
  followups: "Job applications to follow up",
};

const when = (r: Reminder) =>
  r.startsAt ? new Date(r.startsAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }) : null;

export function NotificationsPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { token } = useAuth();
  const { data, error, reload, dismiss } = useNotifications();
  const [device, setDevice] = useState<DeviceStatus>("unsupported");
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    void deviceStatus().then(setDevice);
  }, []);

  const savePrefs = async (patch: Parameters<typeof notificationsApi.updatePrefs>[1]) => {
    if (!token) return;
    setSaveError(null);
    try {
      await notificationsApi.updatePrefs(token, patch);
      await reload();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Couldn't save that.");
    }
  };

  const turnOn = async () => {
    const status = await requestDevicePermission();
    setDevice(status);
    if (status === "granted" && data) await syncDeviceReminders(data.schedule);
  };

  const inbox = data?.inbox ?? [];
  const prefs = data?.prefs;
  const pending = data && device === "granted" ? planNotifications(data.schedule).length : 0;

  return (
    <>
      <PageHeader title="Notifications" subtitle="Reminders from every part of Apex in one place: doses, tasks, habits, interviews, appointments, budgets and follow-ups." icon={<IconBell />} />
      {error && <ErrorText>{error}</ErrorText>}
      {!data && !error && <Loading />}
      {data && prefs && (
        <Columns
          main={
            <Card
              title="Needs attention"
              icon={<IconBell />}
              aside={
                inbox.length > 1 ? (
                  <button type="button" className="link" onClick={() => void dismiss(inbox.map((r) => r.key))}>
                    Clear all
                  </button>
                ) : undefined
              }
            >
              {inbox.length === 0 ? (
                <Empty>You're all caught up.</Empty>
              ) : (
                <div className="reminder-list">
                  {inbox.map((r) => (
                    <div key={r.key} className="reminder">
                      <button type="button" className="reminder-main" onClick={() => isPageId(r.page) && onNavigate(r.page)}>
                        <span className="reminder-kind">{KIND_LABELS[r.kind]}</span>
                        <span className="reminder-title">{r.title}</span>
                        <span className="stat-hint">
                          {r.body}
                          {when(r) ? ` · ${when(r)}` : ""}
                        </span>
                      </button>
                      <div className="reminder-actions">
                        <button type="button" className="icon-btn" onClick={() => isPageId(r.page) && onNavigate(r.page)} aria-label={`Open ${r.title}`}>
                          <IconArrowRight />
                        </button>
                        <button type="button" className="icon-btn" onClick={() => void dismiss([r.key])} aria-label={`Dismiss ${r.title}`}>
                          <IconX />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          }
          side={
            <>
              <Card title="Phone reminders" icon={<IconBell />}>
                {!canScheduleOnDevice() ? (
                  <p className="stat-hint" style={{ margin: 0 }}>
                    In the Apex phone app, these reminders also arrive as notifications, even with the app closed. In the browser they show here and on the bell.
                  </p>
                ) : device === "granted" ? (
                  <p className="stat-hint" style={{ margin: 0 }}>
                    On. {pending} reminder{pending === 1 ? "" : "s"} set on this phone for the next 7 days. Open Apex at least once a week to keep them coming.
                  </p>
                ) : device === "denied" ? (
                  <p className="stat-hint" style={{ margin: 0 }}>
                    Notifications are off for Apex. Turn them on in your phone's Settings → Apps → Apex → Notifications.
                  </p>
                ) : (
                  <>
                    <p className="stat-hint" style={{ margin: 0 }}>Get these reminders as phone notifications, even with the app closed.</p>
                    <button type="button" className="btn btn-primary" onClick={() => void turnOn()}>
                      Turn on reminders
                    </button>
                  </>
                )}
              </Card>
              <Card title="Remind me about" icon={<IconSettings />}>
                <div className="toggle-list">
                  {KINDS.map((k) => (
                    <label key={k} className="toggle-row">
                      <span>{KIND_LABELS[k]}</span>
                      <input type="checkbox" checked={prefs.kinds[k]} onChange={(e) => void savePrefs({ kinds: { [k]: e.target.checked } })} />
                    </label>
                  ))}
                </div>
                <TimeFields prefs={prefs} onSave={savePrefs} />
                {saveError && <ErrorText>{saveError}</ErrorText>}
              </Card>
            </>
          }
        />
      )}
    </>
  );
}

function TimeFields({ prefs, onSave }: { prefs: Prefs; onSave: (patch: Partial<Omit<Prefs, "kinds">>) => Promise<void> }) {
  const time = (key: "habitTime" | "taskTime" | "medStart" | "medEnd", label: string) => (
    <Field label={label}>
      <input type="time" defaultValue={prefs[key]} key={prefs[key]} onBlur={(e) => e.target.value && e.target.value !== prefs[key] && void onSave({ [key]: e.target.value })} />
    </Field>
  );
  return (
    <div className="form-grid">
      {time("habitTime", "Evening habit nudge")}
      {time("taskTime", "Tasks due, at")}
      {time("medStart", "First dose")}
      {time("medEnd", "Last dose")}
      <Field label="Before interviews and appointments" wide>
        <select value={String(prefs.leadMinutes)} onChange={(e) => void onSave({ leadMinutes: Number(e.target.value) })}>
          {[15, 30, 60, 120, 1440].map((m) => (
            <option key={m} value={m}>
              {m === 1440 ? "1 day" : m >= 60 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

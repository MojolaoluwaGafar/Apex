import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "./AuthContext";
import { notificationsApi, type Notifications } from "../api/notifications";
import { syncDeviceReminders } from "../features/notifications/device";
import { NotificationsContext } from "./notificationsContext";

const REFRESH_MS = 5 * 60_000;

/** Fetches the reminders and, in the phone app, re-plans the device's notifications. */
async function fetchAndSync(token: string): Promise<Notifications> {
  const next = await notificationsApi.get(token);
  // Best effort: a phone that refuses scheduling still has the inbox.
  syncDeviceReminders(next.schedule).catch(() => {});
  return next;
}

const loadError = (err: unknown) => (err instanceof Error ? err.message : "Couldn't load reminders.");

/**
 * Keeps the inbox fresh (on every page change, when the app comes back to the
 * foreground, and every few minutes) and, in the phone app, re-plans the
 * device's reminders from the same data each time.
 */
export function NotificationsProvider({ page, children }: { page: string; children: ReactNode }) {
  const { token } = useAuth();
  const [data, setData] = useState<Notifications | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      setData(await fetchAndSync(token));
      setError(null);
    } catch (err) {
      setError(loadError(err));
    }
  }, [token]);

  // Refresh on every page change, when the app returns to the foreground, and every few minutes.
  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = () =>
      fetchAndSync(token)
        .then((next) => {
          if (!active) return;
          setData(next);
          setError(null);
        })
        .catch((err: unknown) => active && setError(loadError(err)));
    void load();
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(onVisible, REFRESH_MS);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [token, page]);

  const dismiss = useCallback(
    async (keys: string[]) => {
      if (!token || keys.length === 0) return;
      // Optimistic: hide straight away, then confirm with the server.
      setData((d) => (d ? { ...d, inbox: d.inbox.filter((r) => !keys.includes(r.key)) } : d));
      await notificationsApi.dismiss(token, keys);
      await reload();
    },
    [token, reload],
  );

  const value = useMemo(() => ({ data, error, reload, dismiss }), [data, error, reload, dismiss]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import type { Scheduled } from "../../api/notifications";
import { planNotifications } from "./plan";

/**
 * Phone reminders (D26). The server can't wake up on time on Render's free
 * plan, so the phone holds the next week of reminders itself: every time the
 * app syncs, it replaces what it scheduled last time with the fresh plan.
 * They fire with the app closed and the server asleep. In a browser this does
 * nothing; the in-app inbox is the baseline there.
 */
export const canScheduleOnDevice = (): boolean => Capacitor.isNativePlatform();

export type DeviceStatus = "unsupported" | "granted" | "denied" | "prompt";

export async function deviceStatus(): Promise<DeviceStatus> {
  if (!canScheduleOnDevice()) return "unsupported";
  const { display } = await LocalNotifications.checkPermissions();
  return display === "granted" ? "granted" : display === "denied" ? "denied" : "prompt";
}

export async function requestDevicePermission(): Promise<DeviceStatus> {
  if (!canScheduleOnDevice()) return "unsupported";
  const { display } = await LocalNotifications.requestPermissions();
  return display === "granted" ? "granted" : display === "denied" ? "denied" : "prompt";
}

/** Replaces every pending reminder with the plan. Only runs once permission is granted. */
export async function syncDeviceReminders(schedule: Scheduled[]): Promise<number> {
  if ((await deviceStatus()) !== "granted") return 0;
  const { notifications: pending } = await LocalNotifications.getPending();
  if (pending.length) await LocalNotifications.cancel({ notifications: pending.map((p) => ({ id: p.id })) });
  const plan = planNotifications(schedule);
  if (plan.length === 0) return 0;
  await LocalNotifications.schedule({
    notifications: plan.map((p) => ({
      id: p.id,
      title: p.title,
      body: p.body,
      extra: { page: p.page, key: p.key },
      // Inexact is fine for reminders (a few minutes late at most) and never
      // sends the user to Android's "Alarms & reminders" settings screen.
      isExactNotification: false,
      schedule: { at: p.at, allowWhileIdle: true },
    })),
  });
  return plan.length;
}

/** Tapping a reminder opens the page that deals with it. Returns an unsubscribe. */
export function onReminderTapped(open: (page: string) => void): () => void {
  if (!canScheduleOnDevice()) return () => {};
  const handle = LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
    const page = (action.notification.extra as { page?: unknown } | undefined)?.page;
    if (typeof page === "string") open(page);
  });
  return () => void handle.then((h) => h.remove());
}

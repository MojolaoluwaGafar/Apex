import { Capacitor, registerPlugin } from "@capacitor/core";
import type { BackgroundGeolocationPlugin, Location } from "@capacitor-community/background-geolocation";
import type { Fix } from "./geo";

/**
 * Where live-run GPS fixes come from (D31).
 *
 * - In the phone app: the native background-geolocation plugin, which keeps
 *   delivering fixes with the screen locked (Android shows a "tracking your
 *   run" notification while it does; iOS uses its location background mode).
 * - In a browser: navigator.geolocation, as before. It stops when the phone locks.
 */

export type LocationError = "denied" | "unavailable";
export type StopWatching = () => void;

/** A plugin location as a tracker fix, or null if it can't be used. Pure, for tests. */
export function fixFromPlugin(loc: Pick<Location, "latitude" | "longitude" | "accuracy" | "time">, now: number = Date.now()): Fix | null {
  if (!Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) return null;
  return { lat: loc.latitude, lng: loc.longitude, acc: Number.isFinite(loc.accuracy) ? loc.accuracy : 999, t: loc.time ?? now };
}

/** Only a refused permission is final; anything else is treated as a weak signal. */
export function errorFromPlugin(code: string | undefined): LocationError | null {
  return code === "NOT_AUTHORIZED" ? "denied" : null;
}

/** True inside the iOS/Android app, where background tracking is available. */
export const canTrackInBackground = (): boolean => Capacitor.isNativePlatform();

type PermissionResult = Record<string, "granted" | "denied" | "prompt" | "prompt-with-rationale">;
// Every Capacitor plugin inherits requestPermissions() from the base Plugin
// class on Android, for the permission aliases it declares.
type WithPermissions = { requestPermissions(options?: { permissions: string[] }): Promise<PermissionResult> };

// registerPlugin returns a proxy; calls go over the bridge to Kotlin/Swift.
const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin & WithPermissions>("BackgroundGeolocation");
// Apex's own Android plugin (android/app/src/main/java/app/apex/life/ApexPermissionsPlugin.java).
const ApexPermissions = registerPlugin<WithPermissions>("ApexPermissions");

/**
 * Android only: ask for location *before* starting the watcher. Android 14+
 * won't start a location foreground service until it's granted. Then ask for
 * notifications (Android 13+), without which the tracking notification is
 * hidden. iOS asks for location inside addWatcher and needs no notification.
 * Returns false if location was refused.
 */
async function askAndroidPermissions(): Promise<boolean> {
  if (Capacitor.getPlatform() !== "android") return true;
  try {
    const loc = await BackgroundGeolocation.requestPermissions({ permissions: ["location"] });
    if (loc.location !== "granted") return false;
  } catch {
    // Fall through: addWatcher asks for location itself.
  }
  try {
    await ApexPermissions.requestPermissions({ permissions: ["notifications"] });
  } catch {
    // Tracking works without the notification being visible.
  }
  return true;
}

export function watchLocation(onFix: (fix: Fix) => void, onError: (e: LocationError) => void): StopWatching {
  if (canTrackInBackground()) {
    let id: string | null = null;
    let stopped = false;
    const startWatcher = () => BackgroundGeolocation.addWatcher(
      {
        // Setting a message is what turns on background updates.
        backgroundTitle: "Apex is tracking your run",
        backgroundMessage: "Distance and route keep recording with the screen locked.",
        requestPermissions: true,
        stale: false,
        distanceFilter: 0,
      },
      (loc, err) => {
        if (err) {
          const e = errorFromPlugin(err.code);
          if (e) onError(e);
          return;
        }
        const fix = loc && fixFromPlugin(loc);
        if (fix) onFix(fix);
      },
    ).then(
      (watcherId) => {
        if (stopped) void BackgroundGeolocation.removeWatcher({ id: watcherId });
        else id = watcherId;
      },
      () => onError("unavailable"),
    );
    void askAndroidPermissions().then((ok) => {
      if (stopped) return;
      if (!ok) {
        onError("denied");
        return;
      }
      startWatcher();
    });
    return () => {
      stopped = true;
      if (id) void BackgroundGeolocation.removeWatcher({ id });
    };
  }

  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    onError("unavailable");
    return () => undefined;
  }
  const id = navigator.geolocation.watchPosition(
    (pos) => onFix({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, t: pos.timestamp }),
    // Only a permission denial is final. Timeouts and "position unavailable"
    // happen transiently on phones; the fix-age check shows them as "waiting".
    (err) => {
      if (err.code === err.PERMISSION_DENIED) onError("denied");
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

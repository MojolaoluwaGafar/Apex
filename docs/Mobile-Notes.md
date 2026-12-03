# Mobile notes: learning log

A running log of how Apex became a phone app, written to teach as it goes ([D29](Decisions.md#d29-the-mobile-app-is-also-a-learning-project-2026-12-02)). Each stage is its own commit. Paragraphs marked **Concept** are new ideas, not boilerplate: read those even if you skip the rest.

---

## Stage 1: a bare Capacitor shell around the web app

**What changed:** Capacitor 9 was added to `apps/web`, which created two native projects, `apps/web/android/` and `apps/web/ios/`. The React app itself is unchanged apart from one meta tag and some CSS padding.

### Concept: what Capacitor actually is

A phone app built with Capacitor is a small native program whose main screen is a full-screen **WebView**: the same browser engine as Chrome (Android) or Safari (iOS), but with no address bar or tabs. The program bundles your built web app (`dist/`) inside the app package and loads it from the phone's own storage, not from a server.

So the app *is* the React app you already have. Capacitor then adds a **bridge**: JavaScript can call native code (Swift/Kotlin) through **plugins**. A plugin is a JS function, such as `BackgroundGeolocation.addWatcher()`, with a native implementation on each platform. That's how a web app reaches things browsers don't allow, like GPS with the screen locked or real push notifications.

```
┌──────────── Android / iOS app ─────────────┐
│  Native shell (Kotlin / Swift)             │
│   ├─ WebView ── loads dist/ (your React)   │
│   └─ Plugins ◄── bridge ──► JS calls       │
└────────────────────────────────────────────┘
          │ HTTPS (fetch)
          ▼
   Apex API on Render
```

### Concept: why Capacitor, not React Native or fully native

| | Capacitor (chosen) | React Native | Native (Swift + Kotlin) |
|---|---|---|---|
| UI code | Your existing React + CSS, unchanged | Rewrite every screen with RN components (`<View>`, not `<div>`) | Rewrite twice, in two languages |
| Shares code with the web app | All of it | Logic only, not UI | None |
| Native features | Through plugins | Through native modules | Direct |
| Feel | A web app in a native frame; fine for forms, lists and charts | Native widgets | Native |

Apex is forms, lists, charts and a map, all already built and tested for the web. The two things the web *can't* do (background GPS, reliable push) are exactly what plugins exist for. React Native would mean rebuilding ~20 screens to gain native-looking widgets the app doesn't need. That's why this was the plan since "Later / beyond V1".

**The honest trade-off:** a WebView app can feel slightly less snappy than native for heavy animation, and iOS reviewers reject apps that are "just a website". Apex isn't one: it ships its UI inside the app and uses native features, which is what the review guidelines care about.

### Concept: bundled app vs. API address

On the web, the page and the API share an origin (one Render service), so the code calls `/api/v1/...` relatively. Inside the app, the page is served from the app itself: Android uses `https://localhost`, iOS uses `capacitor://localhost`. So a relative `/api/v1` would point at the phone. The mobile build therefore bakes in the absolute API address:

- `apps/web/.env.mobile` sets `VITE_API_URL=https://apex-j9y2.onrender.com/api/v1`.
- `pnpm build:mobile` runs `vite build --mode mobile`, and Vite reads `.env.<mode>`.
- The API already allows any origin (CORS `*`), and auth is a bearer token rather than cookies, so cross-origin calls need nothing else.

Capacitor could instead point the WebView at the live site (`server.url`), but then the app is blank offline, every launch waits on Render's free-tier wake-up, and app stores dislike it. See [D30](Decisions.md#d30-the-mobile-app-bundles-the-web-build-and-calls-the-api-by-absolute-url-2026-12-03).

### Concept: the native projects are real source code

`android/` is a normal **Gradle** project (Android's build tool, the equivalent of `pnpm build` for Android). `ios/` is a normal **Xcode** project that uses Swift Package Manager for dependencies. They're committed to git because you'll edit them: permissions, icons, the app name. Capacitor only regenerates the parts it owns:

- `pnpm cap:sync` builds the web app, copies `dist/` into both projects (`android/app/src/main/assets/public`, `ios/App/App/public`; both are git-ignored), and installs native plugin code.
- Everything else in those folders is yours to edit and version.

### Concept: permissions are declared, then asked for

A phone app must **declare** up front what it might use, then **ask** the user at the moment it's needed.

- **Android:** `<uses-permission>` lines in `android/app/src/main/AndroidManifest.xml`. Stage 1 adds `ACCESS_FINE_LOCATION`, so when the web code calls `navigator.geolocation`, Capacitor shows Android's own "Allow location?" dialog.
- **iOS:** a sentence in `ios/App/App/Info.plist` (`NSLocationWhenInUseUsageDescription`) that iOS shows in its dialog. Without it, iOS refuses the request, and Apple rejects the app at review.

### Concept: safe areas

On a phone the app draws edge to edge, under the status bar and the gesture bar. The CSS already used `env(safe-area-inset-top/bottom)`, but those values are only filled in when the viewport tag says `viewport-fit=cover`, which `index.html` now does. The mobile top bar now pads itself down by the status-bar height.

### Building and running it

**Android (works on Windows):**
1. Install Android Studio. You have it. It brings the Android SDK and its own Java 21 (the "JBR").
2. From `apps/web`, run `pnpm cap:sync`, then `pnpm cap:android` to open the project in Android Studio.
3. Plug in your phone with **USB debugging** on: Settings → About phone → tap *Build number* 7 times → Developer options → USB debugging. Then press ▶ Run in Android Studio. Or create an emulator under *Device Manager*.
4. From the command line instead: in `apps/web/android`, `gradlew assembleDebug` builds `app/build/outputs/apk/debug/app-debug.apk`, which you can copy to a phone and install.

**iOS (needs a Mac):** Xcode only runs on macOS, and Apple requires it to build any iOS app. The `ios/` project is ready. On a Mac you'd run `pnpm cap:sync`, then `npx cap open ios`, and press Run. Installing on your own iPhone works with a free Apple ID. Publishing to the App Store needs the $99/year developer program.

**Debugging the WebView:** with the phone plugged in, open `chrome://inspect` in desktop Chrome. Your app's WebView is listed, and *inspect* gives full DevTools (console, network, elements) for the app running on the phone.

### Machine setup notes (this laptop)

- `ANDROID_HOME` was set to `...\Android\Sdk\platform-tools`. It should be the SDK root, `C:\Users\timil\AppData\Local\Android\Sdk`. Android Studio doesn't care, but command-line Gradle does. Fix it in Windows environment variables.
- `JAVA_HOME` points at JDK 17. Capacitor 9's Android build needs Java 21, so use Android Studio's bundled one (`C:\Program Files\Android\Android Studio\jbr`). Android Studio does that automatically.
- Java on this network failed with "Network is unreachable" while curl worked: Java tried IPv6 first. `JAVA_TOOL_OPTIONS=-Djava.net.preferIPv4Stack=true` fixed the command-line build.
- The project lives in OneDrive, which syncs (and briefly locks) files Gradle is writing. A build that fails with `AccessDeniedException` under `app/build/intermediates` just needs that folder deleted (`rm -rf app/build/intermediates`) and the build run again.

---

## Stage 2: background GPS for live runs

**What changed:** live runs keep recording with the screen locked in the phone app. In a browser nothing changes: there's no way to do this on the web, and the hint still says to keep the screen on.

### Concept: why the web can't track with the screen locked

When a phone locks, or the browser goes to the background, the operating system freezes the page to save battery. `navigator.geolocation.watchPosition` simply stops delivering fixes. That's why the web tracker asks for a **wake lock**, which keeps the screen on. No web API asks the OS "keep giving me GPS while I'm in the background", and that is deliberate.

A native app *can* ask, but each OS makes it explicit to the user:

- **Android: a foreground service.** A "service" is native code that runs without a screen. Marking it *foreground* (type `location`) tells Android it's doing something the user knows about, and in exchange the OS doesn't kill it. The price is a **persistent notification** ("Apex is tracking your run") that stays for as long as tracking runs. Android 14+ also requires the `FOREGROUND_SERVICE_LOCATION` permission; the plugin declares it.
- **iOS: a background mode.** `UIBackgroundModes → location` in `Info.plist` says "this app uses location in the background". While a run is tracked, iOS keeps the app alive and shows a blue location indicator in the status bar. Apple reviews whether you really need it, and a run tracker is the textbook case.

### Concept: plugins and `registerPlugin`

The plugin is `@capacitor-community/background-geolocation`: a community plugin, MIT licensed, maintained since Capacitor 2. Installing it adds JS types plus Kotlin and Swift code. On the JS side:

```ts
const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation");
BackgroundGeolocation.addWatcher(options, (location, error) => { ... });
```

`registerPlugin("BackgroundGeolocation")` returns a proxy object. Calling `addWatcher` sends a message over the bridge to the native class registered under that name. The native side then calls your callback each time the OS reports a location. The JS doesn't know or care whether Kotlin or Swift answered.

`cap sync` is what links the native half in: it adds the plugin's Android module to Gradle and its Swift package to `ios/App/CapApp-SPM/Package.swift`.

### How Apex uses it

`apps/web/src/features/liveRun/locationSource.ts` is the one place that knows where fixes come from:

- `Capacitor.isNativePlatform()` is true in the app, so it uses the plugin with a `backgroundMessage`. Setting that message is what turns on background updates.
- In a browser it uses `navigator.geolocation`, as before.

The run tracker (`useRunTracker`) just receives `Fix` objects either way. The state machine, splits and saving are untouched, and the tracker already saves every fix to `localStorage`. See [D31](Decisions.md#d31-background-gps-goes-through-one-location-source-backed-by-the-community-plugin-2026-12-03).

### Concept: "When in use" vs. "Always" location

Both OSs split location permission into *while using the app* and *all the time*. A foreground service (Android) or background mode (iOS) started *while you're in the app* only needs "while using". iOS may later offer the user "Always allow?", which is why `Info.plist` also has the `NSLocationAlwaysAndWhenInUseUsageDescription` sentence. Apex never asks for Android's separate `ACCESS_BACKGROUND_LOCATION`, which Google Play heavily restricts, because tracking always starts from an open app.

### Native settings this stage added

- `capacitor.config.ts`: `android.useLegacyBridge: true`. Without it, Android pauses the WebView's message channel after about 5 minutes in the background, and the fixes stop reaching JS. A real long-run bug the plugin documents.
- `Info.plist`: the "always" usage sentence, and `UIBackgroundModes` → `location`.
- `android/app/src/main/res/values/strings.xml`: the notification channel name users see in Android settings ("Run tracking").

### Concept: patching a dependency (`pnpm patch`)

Capacitor 9 uses a newer Android build plugin (AGP 9), which rejects one line in the plugin's own `build.gradle`: an old optimisation setting, `proguard-android.txt`. This is the risk that comes with being a few days ahead of the plugin ecosystem. Rather than wait, or copy the plugin into the repo, Apex keeps a **patch**:

- `patches/@capacitor-community__background-geolocation@1.3.2.patch` is a one-line diff.
- `pnpm-workspace.yaml` → `patchedDependencies` tells pnpm to apply it on every install: yours, Render's, and any new machine's.
- When the plugin ships a Capacitor 9 release, delete the patch and upgrade.

How it was made: `pnpm patch <pkg>` opens an editable copy of the package, you edit it, then `pnpm patch-commit <folder>` saves the diff. Because a patched package lives in a different `node_modules/.pnpm` folder, run `pnpm cap:sync` afterwards so the Android project points at the patched copy.

### Known limits

- **Android 13+ notification permission:** the tracking notification needs `POST_NOTIFICATIONS`. If the user has refused notifications, tracking still works but the notification is hidden. Asking for notifications properly belongs to the notification work in Part 2.
- **Voice cues** use the browser's speech engine, which may go quiet while the app is backgrounded. The vibration and the per-kilometre splits are still recorded.
- **Battery:** high-accuracy GPS with the screen off costs roughly what a dedicated running app does. Tracking stops when the run is finished or discarded, because that removes the watcher.

### How to test it

1. `pnpm cap:sync` in `apps/web`, then run on your phone from Android Studio.
2. Start a run, lock the phone, and walk for a few minutes. The "Apex is tracking your run" notification should be showing.
3. Unlock: distance and route should include the locked stretch.
4. Plugged in with `chrome://inspect` open, you can watch fixes arrive in the console while the screen is off.

---

## Stage 2b: fixes from the first real-phone test (Samsung A17 5G)

First test on a real phone, walking home. Three problems:

| What you saw | Cause | Fix |
|---|---|---|
| No tracking notification while locked | Android 13+ hides every notification from an app that hasn't been granted **notification permission**, and nothing asked for it. | The app now asks for location, then notifications, *before* tracking starts. |
| Distance slow to start | The tracker only counts fixes accurate to 30 m. For the first 10 to 40 seconds Android hands out rough Wi-Fi/cell fixes while the GPS locks on. Fixes implying more than 43 km/h are rejected as glitches, so a stretch by car or bus never counts. | Working as intended for runs. The start screen now says to wait for "GPS ready". |
| Logged out every time the app closed | On launch the app re-checks your saved login with the server. **Any** failure deleted it, and Render's free tier is asleep at launch, so the first check usually failed. | Only a 401 (server says the login is invalid) logs you out. Anything else retries (1 s, 2 s, 4 s, then every 8 s) behind a "Waking up the server…" message. |

### Concept: writing your own plugin

No installed plugin asks for Android's notification permission, so Apex now has one of its own: `android/app/src/main/java/app/apex/life/ApexPermissionsPlugin.java`. It's tiny:

```java
@CapacitorPlugin(
    name = "ApexPermissions",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class ApexPermissionsPlugin extends Plugin {}
```

- `@CapacitorPlugin(name = ...)` is the name JS uses: `registerPlugin("ApexPermissions")`.
- `permissions` maps a friendly alias to real Android permission strings.
- It needs no methods. Capacitor's base `Plugin` class already has `checkPermissions()` and `requestPermissions()`, which work from the declared aliases. Every plugin gets them, which is also how Apex asks the GPS plugin for `location` up front.
- npm plugins are registered by `cap sync`. A plugin in the app's own code is registered by hand in `MainActivity.onCreate` with `registerPlugin(ApexPermissionsPlugin.class)`, *before* `super.onCreate`, which starts the bridge.

That's the whole plugin model: a named native class, methods marked `@PluginMethod`, and JS calling it by name. The plugins you install from npm are the same shape, just bigger.

### Concept: why the permission order matters

Android 14+ refuses to start a location **foreground service** unless location permission is *already* granted. The plugin used to start its service and ask for permission at the same moment. It recovered once you tapped Allow, but that's fragile. Now:

1. `requestPermissions(["location"])`: refused means "GPS: denied", and no service starts.
2. `requestPermissions(["notifications"])`: refused still lets tracking work, just with no visible notification.
3. Only then `addWatcher`.

iOS needs none of this: its plugin asks for location inside `addWatcher`, and background location there doesn't need a notification.

### Samsung: let the app run in the background

Samsung's battery saver is aggressive and can stop background apps, foreground service or not. If tracking still stops with the phone locked: **Settings → Apps → Apex → Battery → Unrestricted**. Also check **Settings → Battery → Background usage limits** and make sure Apex isn't under "Sleeping apps" or "Deep sleeping apps". [dontkillmyapp.com](https://dontkillmyapp.com/samsung) tracks this per manufacturer.

## Stage 3: reminders as phone notifications (D26)

Part 2 of the brief asked for one shared reminder service with real push in the phone app. The in-app inbox (the bell) works everywhere; on the phone, the same reminders also become system notifications that arrive with the app closed.

### Concept: push notifications vs. local notifications

There are two ways a notification reaches a phone:

- **Push (remote):** your server tells Google's Firebase Cloud Messaging (or Apple's APNs), which wakes the phone. It needs a Firebase project, a `google-services.json` in the Android app, a server key, and a server that is awake at the moment it wants to send.
- **Local:** the app tells the phone's own OS "show this at 20:00 on Friday". The OS keeps the alarm and fires it even if the app is closed and the phone has no internet.

Apex uses **local** notifications (`@capacitor/local-notifications`). Render's free plan sleeps after 15 idle minutes, so a server-sent "take your 08:00 dose" would often never go out. Instead, every time the app syncs, it asks the API for the next 7 days of reminders and hands them to the OS. The trade-off: if you don't open Apex for over a week, the scheduled reminders run out. Push would remove that limit, at the cost of Firebase and an always-on server.

### Concept: whose clock?

The server doesn't know your timezone. A dose "at 20:00" means 20:00 *on the phone*, so the API returns `{ date, time }` and the app turns it into a real moment with `new Date(y, m, d, 20, 0)`, which JavaScript reads in the device's timezone. An interview, though, happens at one real instant everywhere, so the API returns an ISO timestamp for those. The app also sends its local date and time (`?local=2026-12-04T21:00`) so "today" and "after 8 pm" follow your clock, not the server's UTC.

### Concept: replacing, not adding

Reminders change: you log a dose, tick a habit, move an interview. Instead of tracking each one, the app **cancels everything it scheduled and schedules the fresh plan** on each sync (app start, every page change, coming back to the foreground). Each reminder gets a stable numeric id from its key (`med:<id>:<date>:<n>` hashed to a 31-bit integer), because native notification ids must be integers.

### Concept: exact vs. inexact alarms

Android 12+ splits alarms into **exact** (to the second, needs the "Alarms & reminders" special permission) and **inexact** (the OS may batch them a few minutes late to save battery). The plugin defaults to exact and, if not yet allowed, opens the Alarms & reminders settings screen on every `schedule()`. That would pop up on every sync, so Apex schedules reminders as **inexact** (`isExactNotification: false`) with `allowWhileIdle`, which still fires in Doze. A few minutes late is fine for a reminder.

### Limits worth knowing

- iOS keeps at most 64 pending notifications per app, so Apex schedules only the soonest 60.
- Android 13+ asks for notification permission at runtime. Apex asks from the Notifications page ("Turn on reminders"), not on launch.
- Samsung's battery settings (see stage 2b) can delay or drop alarms for "sleeping" apps; Unrestricted fixes it.

### How to test it

1. Install the new APK, open Apex, go to **Notifications** (the bell), tap **Turn on reminders**, allow.
2. Set "Evening habit nudge" to two minutes from now (with a habit not yet checked off today).
3. Close the app completely and lock the phone. The "habits left today" notification should arrive within a few minutes; tapping it opens Habits.


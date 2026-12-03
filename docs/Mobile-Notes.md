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

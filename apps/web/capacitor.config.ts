import type { CapacitorConfig } from "@capacitor/cli";

// Capacitor wraps the built web app (dist/) in a native iOS/Android shell.
// See docs/Mobile-Notes.md for what each setting means.
const config: CapacitorConfig = {
  // The app's permanent identity on the Play Store / App Store.
  appId: "app.apex.life",
  appName: "Apex",
  // `pnpm cap:sync` copies this folder into the native projects.
  webDir: "dist",
  android: {
    // The app is served from https://localhost inside the WebView; the API is
    // on Render over HTTPS, so no plain-HTTP traffic is needed.
    allowMixedContent: false,
    // Background GPS (D31): the newer message channel between native code and
    // the WebView stalls after ~5 minutes in the background, so fixes from a
    // locked phone would stop reaching the run tracker. The legacy bridge doesn't.
    useLegacyBridge: true,
  },
};

export default config;

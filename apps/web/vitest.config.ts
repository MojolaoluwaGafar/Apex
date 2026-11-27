import { defineConfig } from "vitest/config";

// Separate from vite.config.ts so tests don't load the dev-server HTTPS and
// proxy setup. Pure logic only for now: Node environment, no DOM.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});

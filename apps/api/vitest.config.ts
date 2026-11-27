import { config as loadEnv } from "dotenv";
import { defineConfig } from "vitest/config";

loadEnv();

// Tests run against a separate database (default: <your db name>_test on the
// same server) so your real data is never touched. Override with TEST_DATABASE_URL.
function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL (or TEST_DATABASE_URL) must be set to run tests");
  const url = new URL(base);
  url.pathname = `${url.pathname}_test`;
  return url.toString();
}

const databaseUrl = testDatabaseUrl();
// globalSetup runs in this (main) process, which doesn't receive `test.env`.
process.env.TEST_DATABASE_URL = databaseUrl;

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/globalSetup.ts"],
    // Integration tests share one database; run files one at a time.
    fileParallelism: false,
    env: {
      DATABASE_URL: databaseUrl,
      TEST_DATABASE_URL: databaseUrl,
      JWT_SECRET: process.env.JWT_SECRET ?? "test-secret-that-is-at-least-32-characters-long",
      ANTHROPIC_API_KEY: "",
    },
  },
});

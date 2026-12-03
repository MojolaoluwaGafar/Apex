// Restoring a saved login. The phone app signed people out on every launch,
// because Render's free tier is asleep and the first check failed (2026-12-03).
import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { isSignedOut, retryDelayMs } from "./session";

describe("isSignedOut", () => {
  it("signs out only when the server rejects the token", () => {
    expect(isSignedOut(new ApiRequestError(401, "Invalid or expired token"))).toBe(true);
  });

  it("keeps the login when the server is waking up or unreachable", () => {
    expect(isSignedOut(new ApiRequestError(502, "Bad gateway"))).toBe(false);
    expect(isSignedOut(new ApiRequestError(503, "Unavailable"))).toBe(false);
    expect(isSignedOut(new ApiRequestError(500, "Oops"))).toBe(false);
    expect(isSignedOut(new TypeError("Failed to fetch"))).toBe(false);
  });
});

describe("retryDelayMs", () => {
  it("backs off, then settles at 8 seconds", () => {
    expect([0, 1, 2, 3, 4, 10].map(retryDelayMs)).toEqual([1000, 2000, 4000, 8000, 8000, 8000]);
  });
});

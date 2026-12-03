import { ApiRequestError } from "../../api/client";

/**
 * Restoring a saved login on app start. Only the server saying the token is
 * no good (401) signs you out. Anything else (no signal, a timeout, Render's
 * free tier still waking up and answering 502/503) is temporary: keep the
 * token and try again.
 */
export function isSignedOut(err: unknown): boolean {
  return err instanceof ApiRequestError && err.status === 401;
}

/** Wait before retry number `attempt` (0-based): 1s, 2s, 4s, then every 8s. */
export function retryDelayMs(attempt: number): number {
  return Math.min(1000 * 2 ** Math.max(0, attempt), 8000);
}

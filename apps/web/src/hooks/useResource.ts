import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { ApiRequestError } from "../api/client";

type State<T> = { data: T | null; error: string | null; isLoading: boolean };

const loadError = (err: unknown) =>
  err instanceof ApiRequestError ? err.message : "Couldn't load data. Is the API running?";

/**
 * Loads data with the current auth token and exposes `reload` (awaitable) for
 * after mutations. `loader` must be stable: define it at module level or wrap
 * it in useCallback.
 */
export function useResource<T>(loader: (token: string) => Promise<T>) {
  const { token } = useAuth();
  const [state, setState] = useState<State<T>>({ data: null, error: null, isLoading: true });

  useEffect(() => {
    if (!token) return;
    let active = true;
    loader(token)
      .then((data) => active && setState({ data, error: null, isLoading: false }))
      .catch((err: unknown) => active && setState((s) => ({ ...s, error: loadError(err), isLoading: false })));
    return () => {
      active = false;
    };
  }, [token, loader]);

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      const data = await loader(token);
      setState({ data, error: null, isLoading: false });
    } catch (err) {
      setState((s) => ({ ...s, error: loadError(err), isLoading: false }));
    }
  }, [token, loader]);

  return { ...state, reload };
}

/** Converts a thrown error into a message suitable for a form. */
export function errorMessage(err: unknown): string {
  return err instanceof ApiRequestError ? err.message : "Something went wrong";
}

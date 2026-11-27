import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { areasApi, type Area } from "../api/areas";
import { errorMessage } from "../hooks/useResource";
import { useAuth } from "./AuthContext";
import { AreasContext } from "./areasContext";

/** Loads the user's areas once; navigation, the dashboard and area pages share them. */
export function AreasProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      setAreas(await areasApi.list(token));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    areasApi
      .list(token)
      .then((data) => {
        if (!active) return;
        setAreas(data);
        setError(null);
      })
      .catch((err: unknown) => active && setError(errorMessage(err)))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [token]);

  const value = useMemo(() => ({ areas, isLoading, error, reload }), [areas, isLoading, error, reload]);
  return <AreasContext.Provider value={value}>{children}</AreasContext.Provider>;
}

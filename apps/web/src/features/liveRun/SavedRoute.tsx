import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { runsApi, type RoutePoint } from "../../api/modules";
import { errorMessage } from "../../hooks/useResource";
import { RouteMap } from "./RouteMap";

/** Loads a saved run's GPS trace on demand and draws it. */
export function SavedRoute({ runId }: { runId: string }) {
  const { token } = useAuth();
  const [points, setPoints] = useState<RoutePoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    runsApi
      .route(token, runId)
      .then((r) => active && setPoints(r.routePoints))
      .catch((err: unknown) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [token, runId]);

  const segments = useMemo(() => (points ? [points.map((p) => [p[0], p[1]] as [number, number])] : []), [points]);

  if (error) return <div className="error">{error}</div>;
  if (!points) return <div className="saved-route saved-route-loading" />;
  return <RouteMap className="saved-route" segments={segments} fit />;
}

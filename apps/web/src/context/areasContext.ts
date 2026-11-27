import { createContext, useContext } from "react";
import type { Area } from "../api/areas";

export type AreasContextValue = {
  /** Active (non-archived) areas in the user's order, built-ins included. */
  areas: Area[];
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

export const AreasContext = createContext<AreasContextValue | null>(null);

export function useAreas(): AreasContextValue {
  const ctx = useContext(AreasContext);
  if (!ctx) throw new Error("useAreas must be used inside <AreasProvider>");
  return ctx;
}

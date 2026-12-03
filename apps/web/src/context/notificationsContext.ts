import { createContext, useContext } from "react";
import type { Notifications } from "../api/notifications";

export type NotificationsState = {
  data: Notifications | null;
  error: string | null;
  reload: () => Promise<void>;
  dismiss: (keys: string[]) => Promise<void>;
};

export const NotificationsContext = createContext<NotificationsState | null>(null);

export function useNotifications(): NotificationsState {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error("useNotifications must be used inside NotificationsProvider");
  return ctx;
}

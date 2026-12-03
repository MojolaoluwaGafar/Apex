import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { fetchMe, login as loginRequest, register as registerRequest } from "../api/auth";
import type { AuthUser, LoginInput, RegisterInput } from "../api/auth";
import { isSignedOut, retryDelayMs } from "../features/auth/session";

const TOKEN_STORAGE_KEY = "apex.token";

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  /** A saved login is being restored but the server hasn't answered yet (e.g. waking up). */
  reconnecting: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  /** Replaces the signed-in user after a server change (e.g. onboarding). */
  updateUser: (user: AuthUser) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors (private browsing, blocked storage, etc.)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(readStoredToken()));
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }

    let isActive = true;
    let timer: number | undefined;
    setIsLoading(true);

    // Keep trying until the server answers: only a 401 means the login is gone.
    const attempt = (n: number) => {
      fetchMe(token)
        .then((me) => {
          if (!isActive) return;
          setUser(me);
          setReconnecting(false);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (!isActive) return;
          if (isSignedOut(err)) {
            setToken(null);
            setUser(null);
            writeStoredToken(null);
            setReconnecting(false);
            setIsLoading(false);
            return;
          }
          setReconnecting(true);
          timer = window.setTimeout(() => attempt(n + 1), retryDelayMs(n));
        });
    };
    attempt(0);

    return () => {
      isActive = false;
      window.clearTimeout(timer);
    };
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      reconnecting,
      login: async (input) => {
        const result = await loginRequest(input);
        setUser(result.user);
        setToken(result.token);
        writeStoredToken(result.token);
      },
      register: async (input) => {
        await registerRequest(input);
      },
      updateUser: setUser,
      logout: () => {
        setUser(null);
        setToken(null);
        writeStoredToken(null);
      },
    }),
    [user, token, isLoading, reconnecting],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return ctx;
}

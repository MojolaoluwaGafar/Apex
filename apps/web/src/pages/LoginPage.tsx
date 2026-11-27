import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { ApiRequestError } from "../api/client";
import { AuthLayout } from "../components/AuthLayout";
import { ErrorText } from "../components/ui";
import { IconArrowRight } from "../components/icons";

type LoginPageProps = {
  onSwitchToRegister: () => void;
};

export function LoginPage({ onSwitchToRegister }: LoginPageProps) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login({ email, password });
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to see today's snapshot."
      footer={
        <>
          No account?{" "}
          <button type="button" onClick={onSwitchToRegister} className="link">
            Create one
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit}>
        <label className="field">
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <label className="field">
          Password
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </label>

        {error && <ErrorText>{error}</ErrorText>}

        <button type="submit" disabled={isSubmitting} className="btn btn-accent btn-block" style={{ marginTop: 4 }}>
          {isSubmitting ? "Logging in…" : (
            <>
              Log in <IconArrowRight />
            </>
          )}
        </button>
      </form>
    </AuthLayout>
  );
}

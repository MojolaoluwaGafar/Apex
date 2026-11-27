import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { ApiRequestError } from "../api/client";
import { AuthLayout } from "../components/AuthLayout";
import { ErrorText } from "../components/ui";
import { IconArrowRight } from "../components/icons";

type RegisterPageProps = {
  onSwitchToLogin: () => void;
};

export function RegisterPage({ onSwitchToLogin }: RegisterPageProps) {
  const { register, login } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await register({ firstName, email, password });
      await login({ email, password });
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start tracking your trajectory."
      footer={
        <>
          Already have an account?{" "}
          <button type="button" onClick={onSwitchToLogin} className="link">
            Log in
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit}>
        <label className="field">
          First name
          <input type="text" required minLength={2} autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Timi" />
        </label>
        <label className="field">
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <label className="field">
          Password
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
        </label>

        {error && <ErrorText>{error}</ErrorText>}

        <button type="submit" disabled={isSubmitting} className="btn btn-accent btn-block" style={{ marginTop: 4 }}>
          {isSubmitting ? "Creating account…" : (
            <>
              Create account <IconArrowRight />
            </>
          )}
        </button>
      </form>
    </AuthLayout>
  );
}

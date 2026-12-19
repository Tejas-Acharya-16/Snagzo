import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useAppSelector } from "../app/hooks";
import { selectAuthStatus } from "../features/auth/authSlice";
import { problemMessage } from "../lib/format";
import { useLoginMutation } from "../services/api";
import { ErrorNote } from "../components/ui";

/** Only paths inside the app are followed after sign-in; anything else from history state is ignored. */
function safeReturnPath(state: unknown): string | null {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === "string" && /^\/[a-z0-9/_-]*$/i.test(from) && from !== "/login" ? from : null;
}

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [login, { isLoading, error }] = useLoginMutation();
  const status = useAppSelector(selectAuthStatus);
  const navigate = useNavigate();
  const location = useLocation();

  if (status === "signedIn") return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const session = await login({ email: email.trim(), password }).unwrap();
      navigate(safeReturnPath(location.state) ?? (session.user.role === "OWNER" ? "/dashboard" : "/orders"), { replace: true });
    } catch {
      // shown below from the mutation's error
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl bg-paper p-6 shadow-[0_0_0_1.5px_var(--color-lime)] sm:p-8" noValidate>
        <h1 className="text-4xl">
          snagzo <span className="bg-lime px-1">ops</span>
        </h1>
        <p className="mt-2 text-muted">Sign in to pack, ship and run the shop.</p>
        <div className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Email</span>
            <input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Password</span>
            <input
              className="field"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <ErrorNote message={problemMessage(error)} />
          <button type="submit" className="btn btn-primary w-full" disabled={isLoading || !email || !password}>
            {isLoading ? "Signing in…" : "Sign in"}
          </button>
        </div>
        <p className="mt-6 border-t border-dashed border-ink/30 pt-4 text-xs text-muted">
          Five wrong passwords lock the account for 15 minutes.
        </p>
      </form>
    </main>
  );
}

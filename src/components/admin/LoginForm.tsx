"use client";

import { useState } from "react";

export function LoginForm({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="adm-card"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        try {
          const res = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: f.get("email"), password: f.get("password") }),
          });
          if (res.ok) { location.href = next; return; }
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          setError(body.error ?? "Sign-in didn't work. Try again.");
        } catch {
          setError("You seem to be offline. Try again when you're connected.");
        }
        setBusy(false);
      }}
    >
      <label className="adm-field">
        <span>Email</span>
        <input type="email" name="email" autoComplete="username" required />
      </label>
      <label className="adm-field">
        <span>Password</span>
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      {error && <p className="adm-msg err" role="alert">{error}</p>}
      <button className="adm-btn" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

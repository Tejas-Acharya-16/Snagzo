"use client";

import { useState } from "react";

export function SignOutButton({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="adm-link-btn"
      title={`Signed in as ${email}`}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
        location.href = "/admin/login";
      }}
    >
      Sign out
    </button>
  );
}

import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";
import { adminConfigured, safeNext } from "@/lib/server/admin/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="adm-login">
      <h1>Snagzo admin</h1>
      <p className="adm-sub">For the shop owner only.</p>
      {adminConfigured()
        ? <LoginForm next={safeNext(next)} />
        : <p className="adm-msg err">The admin page is not connected to the database yet. The setup steps are in docs/ADMIN.md.</p>}
    </div>
  );
}

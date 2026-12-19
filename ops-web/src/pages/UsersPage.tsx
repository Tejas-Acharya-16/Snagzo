import { useState, type FormEvent } from "react";
import { problemMessage } from "../lib/format";
import { useCreateUserMutation, useDeactivateUserMutation, useUsersQuery } from "../services/api";
import type { User } from "../services/types";
import { ErrorNote, Loading, PageTitle } from "../components/ui";

function Member({ user }: { user: User }) {
  const [confirming, setConfirming] = useState(false);
  const [deactivate, { isLoading, error }] = useDeactivateUserMutation();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <span>
        <span className="font-semibold">{user.name}</span> <span className="text-muted">{user.email}</span>
        <span className="block text-sm">{user.role === "OWNER" ? "Owner" : "Packer: sees orders, packs and ships"}</span>
      </span>
      {user.role === "PACKER" ? (
        confirming ? (
          <span className="flex gap-2">
            <button type="button" className="btn btn-danger" disabled={isLoading} onClick={() => deactivate(user.id)}>Remove access</button>
            <button type="button" className="btn btn-quiet" onClick={() => setConfirming(false)}>Keep</button>
          </span>
        ) : (
          <button type="button" className="btn btn-quiet" onClick={() => setConfirming(true)}>Remove access</button>
        )
      ) : null}
      <ErrorNote message={problemMessage(error)} />
    </li>
  );
}

export function UsersPage() {
  const { data, isLoading, error } = useUsersQuery();
  const [create, created] = useCreateUserMutation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await create({ ...form, email: form.email.trim(), role: "PACKER" }).unwrap();
      setForm({ name: "", email: "", password: "" });
    } catch {
      // shown below
    }
  }

  return (
    <>
      <PageTitle>Team</PageTitle>
      {isLoading ? <Loading /> : null}
      <ErrorNote message={problemMessage(error)} />
      {data ? <ul className="mb-10 divide-y divide-dashed divide-ink/25 rounded-lg border border-ink/15 bg-white">{data.map((u) => <Member key={u.id} user={u} />)}</ul> : null}

      <h2 className="mb-1 text-2xl">Add a packer</h2>
      <p className="mb-4 max-w-prose text-muted">Packers see the orders board and can mark orders packed, shipped and delivered. Share the password in person.</p>
      <form onSubmit={submit} className="grid max-w-xl gap-3 sm:grid-cols-2">
        <label><span className="mb-1 block text-sm font-semibold">Name</span>
          <input className="field" value={form.name} maxLength={40} required onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label><span className="mb-1 block text-sm font-semibold">Email</span>
          <input className="field" type="email" value={form.email} maxLength={120} required onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label className="sm:col-span-2"><span className="mb-1 block text-sm font-semibold">Password, at least 12 characters</span>
          <input className="field" type="password" autoComplete="new-password" minLength={12} value={form.password} required onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <div className="sm:col-span-2 space-y-2">
          <button type="submit" className="btn btn-primary" disabled={created.isLoading || form.password.length < 12}>Add packer</button>
          <ErrorNote message={problemMessage(created.error)} />
          {created.isSuccess ? <p role="status" className="text-sm">Added. They can sign in now.</p> : null}
        </div>
      </form>
    </>
  );
}

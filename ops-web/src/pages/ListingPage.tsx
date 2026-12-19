import { useState, type FormEvent } from "react";
import { problemMessage, rupees } from "../lib/format";
import { useAiStatusQuery, useListingDraftMutation } from "../services/api";
import type { Grade, ListingRequest } from "../services/types";
import { ErrorNote, PageTitle } from "../components/ui";

const EMPTY: ListingRequest = { brand: "", item: "", size: "", colour: "", mrp: 0, flawNotes: [], grade: "" };

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="text-sm underline underline-offset-4"
      onClick={() => void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function ListingPage() {
  const [form, setForm] = useState(EMPTY);
  const [notes, setNotes] = useState("");
  const { data: ai } = useAiStatusQuery();
  const [draft, { data, isLoading, error }] = useListingDraftMutation();
  const set = <K extends keyof ListingRequest>(k: K, v: ListingRequest[K]) => setForm((f) => ({ ...f, [k]: v }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const flawNotes = notes.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 5);
    void draft({ ...form, flawNotes });
  }

  return (
    <>
      <PageTitle>Listing helper</PageTitle>
      <p className="mb-6 max-w-prose text-muted">
        Type what is on the label and what the flaw is. You get a title, a description and the allowed discount for the grade.
        {ai?.enabled ? " AI writes the first draft; you edit it before it goes on the site." : " AI is off, so you get the plain template."} Prices always follow the grade rule.
      </p>
      <div className="grid gap-8 lg:grid-cols-2">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label><span className="mb-1 block text-sm font-semibold">Brand</span>
              <input className="field" value={form.brand} onChange={(e) => set("brand", e.target.value)} maxLength={40} required /></label>
            <label><span className="mb-1 block text-sm font-semibold">Item</span>
              <input className="field" value={form.item} onChange={(e) => set("item", e.target.value)} maxLength={60} required placeholder="Oxford shirt" /></label>
            <label><span className="mb-1 block text-sm font-semibold">Size</span>
              <input className="field" value={form.size} onChange={(e) => set("size", e.target.value)} maxLength={12} required /></label>
            <label><span className="mb-1 block text-sm font-semibold">Colour</span>
              <input className="field" value={form.colour} onChange={(e) => set("colour", e.target.value)} maxLength={30} /></label>
            <label><span className="mb-1 block text-sm font-semibold">Tag price (MRP)</span>
              <input className="field tabular" type="number" inputMode="numeric" min={100} max={100000} value={form.mrp || ""} onChange={(e) => set("mrp", Number(e.target.value))} required /></label>
            <label><span className="mb-1 block text-sm font-semibold">Flaw grade</span>
              <select className="field" value={form.grade} onChange={(e) => set("grade", e.target.value as Grade | "")}>
                <option value="">Suggest one</option>
                <option value="small">Small (70 to 80% off)</option>
                <option value="medium">Medium (75 to 80% off)</option>
                <option value="large">Large (80 to 90% off)</option>
              </select></label>
          </div>
          <label className="block"><span className="mb-1 block text-sm font-semibold">Flaw notes, one per line, with size and place</span>
            <textarea className="field min-h-28" value={notes} onChange={(e) => setNotes(e.target.value)} required
              placeholder="Pulled thread on the left cuff, about 1 cm" /></label>
          <button type="submit" className="btn btn-primary" disabled={isLoading}>{isLoading ? "Writing…" : "Write the listing"}</button>
          <ErrorNote message={problemMessage(error)} />
        </form>

        <section aria-live="polite" aria-label="Draft">
          {data ? (
            <div className="stitch rounded-lg p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-2xl">{data.title}</h2><CopyButton text={data.title} />
              </div>
              <p className="mt-3">{data.description}</p>
              <div className="mt-1 text-right"><CopyButton text={data.description} /></div>
              <dl className="mt-4 grid grid-cols-2 gap-y-2 border-t border-dashed border-ink/30 pt-4 text-sm">
                <dt className="text-muted">Grade</dt><dd className="font-semibold capitalize">{data.grade}</dd>
                <dt className="text-muted">Allowed discount</dt><dd className="tabular">{data.discountMin} to {data.discountMax}% off</dd>
                <dt className="text-muted">At {data.suggestedOff}% off</dt><dd className="tabular font-display text-xl font-extrabold">{rupees(data.priceAtSuggested)}</dd>
              </dl>
              {data.gradeReason ? <p className="mt-3 text-sm">{data.gradeReason}</p> : null}
              {data.notes.map((n) => <p key={n} className="mt-2 text-sm text-muted">{n}</p>)}
              <p className="mt-4 text-xs text-muted">{data.source === "ai" ? "Drafted by AI and checked against the listing rules." : "Plain template."} Nothing is published from here.</p>
            </div>
          ) : (
            <div className="stitch rounded-lg p-5 text-muted">The draft shows up here.</div>
          )}
        </section>
      </div>
    </>
  );
}

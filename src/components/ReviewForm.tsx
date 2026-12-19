"use client";

import { useState, type FormEvent } from "react";

type Item = { id: string; brand: string; title: string };
type Props = { orderId: string; firstName: string; items: Item[] };

const LABELS = ["", "1 star", "2 stars", "3 stars", "4 stars", "5 stars"];

/** On the order page: the buyer rates a piece. It goes to the owner for a quick check before it shows. */
export function ReviewForm({ orderId, firstName, items }: Props) {
  const [pieceId, setPieceId] = useState(items[0]?.id ?? "");
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [name, setName] = useState(firstName);
  const [last4, setLast4] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function send(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (rating === 0) return setError("Pick a rating.");
    setState("sending");
    try {
      const r = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, phoneLast4: last4, pieceId, name, rating, text, consent }),
      });
      const data = (await r.json().catch(() => ({}))) as { error?: string; issues?: { message: string }[] };
      if (!r.ok) {
        setState("idle");
        return setError(data.issues?.[0]?.message ?? data.error ?? "Could not send your review. Try again.");
      }
      setState("done");
    } catch {
      setState("idle");
      setError("Could not send your review. Check your connection and try again.");
    }
  }

  if (state === "done") {
    return (
      <section className="review-card" aria-labelledby="rv-h">
        <h2 id="rv-h">Thanks, {name}</h2>
        <p role="status">Your review goes up on Snagzo after a quick check.</p>
      </section>
    );
  }

  return (
    <section className="review-card" aria-labelledby="rv-h">
      <h2 id="rv-h">Rate your piece</h2>
      <p>Once it arrives, tell other buyers how it is.</p>
      <form className="fields" onSubmit={send} noValidate>
        {items.length > 1 && (
          <label className="field">
            Piece
            <select value={pieceId} onChange={(e) => setPieceId(e.target.value)}>
              {items.map((it) => <option key={it.id} value={it.id}>{it.brand} {it.title}</option>)}
            </select>
          </label>
        )}
        <fieldset className="rate">
          <legend>Your rating</legend>
          <div className="rate-stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n}>
                <input type="radio" id={`rate-${n}`} name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
                <label htmlFor={`rate-${n}`} className={n <= rating ? "on" : undefined}>
                  <span aria-hidden="true">★</span>
                  <span className="sr-only">{LABELS[n]}</span>
                </label>
              </span>
            ))}
          </div>
        </fieldset>
        <label className="field">
          Your review
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={400} required />
          <small className="muted">{text.trim().length}/400</small>
        </label>
        <label className="field">
          Name to show
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" required />
        </label>
        <label className="field">
          Last 4 digits of your phone number
          <input value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" maxLength={4} required />
        </label>
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          Show my name and review on Snagzo
        </label>
        {error && <p className="form-err" role="alert">{error}</p>}
        <button type="submit" className="btn btn-dark" disabled={state === "sending"}>{state === "sending" ? "Sending" : "Send review"}</button>
      </form>
    </section>
  );
}

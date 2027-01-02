"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { previewMode, site } from "@/config/site";
import { inr } from "@/lib/pricing";
import { CHIPS, DEFAULT_ANSWER, faqAnswer, matchIntent, type Answer, type Intent } from "@/lib/support/faq";

type Msg = { id: number; who: "bot" | "me"; text: string; handoff?: boolean; ai?: boolean };
type Track =
  | { found: false }
  | { found: true; id: string; statusLabel: string; statusText: string; placedOn: string; total: number; items: { brand: string; title: string; size: string }[] };

const GREETING = "Hi, I am the Snagzo assistant, an AI. I can answer questions about shipping, returns, payments and the pieces. I cannot change or cancel orders.";

/** wa.me link with a fixed message. Nothing the visitor typed is put into it. */
function waLink(): string | null {
  if (!site.whatsapp || !/^\d{10,15}$/.test(site.whatsapp)) return null;
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent("Hi Snagzo, I need help with my order.")}`;
}

export function SupportChat() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Phones only (the CSS ignores it elsewhere): the pill shrinks to its icon while the buyer scrolls down, so it stops
  // covering photos and card text, and stays an icon on product pages, where it used to sit over the photo thumbnails.
  const [scrolledDown, setScrolledDown] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 0, who: "bot", text: GREETING }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [trackResult, setTrackResult] = useState<Track | null>(null);
  const [trackError, setTrackError] = useState("");
  const nextId = useRef(1);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const push = (m: Omit<Msg, "id">) => setMsgs((all) => [...all, { ...m, id: nextId.current++ }]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 80) setScrolledDown(false);
      else if (y - last > 8) setScrolledDown(true);
      else if (last - y > 8) setScrolledDown(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, tracking, trackResult, busy]);

  function close() {
    setOpen(false);
    fabRef.current?.focus();
  }

  function showAnswer(a: Answer, ai = false) {
    push({ who: "bot", text: a.reply, handoff: a.handoff, ai });
    if (a.action === "track") {
      setTracking(true);
      setTrackResult(null);
      setTrackError("");
    }
  }

  function chip(intent: Intent, label: string) {
    push({ who: "me", text: label });
    showAnswer(faqAnswer(intent));
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim().slice(0, 500);
    if (!q || busy) return;
    setText("");
    push({ who: "me", text: q });
    // The static preview has no server: it answers from the fixed answers only.
    if (previewMode) {
      const i = matchIntent(q);
      showAnswer(i ? faqAnswer(i) : DEFAULT_ANSWER);
      return;
    }
    setBusy(true);
    try {
      const prior = msgs.filter((m) => m.who === "me").slice(-4).map((m) => ({ role: "user" as const, content: m.text }));
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: [...prior, { role: "user", content: q }] }),
      });
      if (res.status === 429) {
        push({ who: "bot", text: "You are sending messages quickly. Please wait a minute and try again." });
      } else if (!res.ok) {
        showAnswer(DEFAULT_ANSWER);
      } else {
        const data = (await res.json()) as Answer & { source?: string };
        showAnswer({ reply: data.reply, handoff: data.handoff, action: data.action }, data.source === "ai");
      }
    } catch {
      showAnswer(DEFAULT_ANSWER);
    } finally {
      setBusy(false);
    }
  }

  async function track(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const orderId = String(f.get("orderId") ?? "");
    const phone = String(f.get("phone") ?? "");
    setTrackError("");
    setTrackResult(null);
    if (previewMode) {
      setTrackError("Order tracking works on the live shop. This is a preview.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/support/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderId, phone }) });
      if (res.status === 429) setTrackError("Too many tries. Please wait a minute.");
      else if (res.status === 400) setTrackError("Check the order number and the 10-digit phone number.");
      else if (!res.ok) setTrackError("Something went wrong. Please try again.");
      else setTrackResult((await res.json()) as Track);
    } catch {
      setTrackError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const wa = waLink();

  return (
    <>
      <button
        ref={fabRef}
        type="button"
        className="chat-fab"
        aria-label="Ask AI"
        data-compact={!open && (scrolledDown || pathname.startsWith("/p/")) ? "" : undefined}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeDasharray="3 2.2" />
        </svg>
        <span className="chat-fab-label">Ask AI</span>
      </button>

      {open && (
        <section id={panelId} className="chat-panel" role="dialog" aria-label="Ask Snagzo AI" onKeyDown={(e) => e.key === "Escape" && close()}>
          <header className="chat-head">
            <div>
              <strong>Ask Snagzo AI</strong>
              <span>AI assistant. It cannot change orders.</span>
            </div>
            <button type="button" className="chat-x" onClick={close} aria-label="Close help">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            </button>
          </header>

          <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions">
            {msgs.map((m) => (
              <div key={m.id} className={m.who === "me" ? "chat-msg chat-me" : "chat-msg chat-bot"}>
                {m.text.split("\n").map((line, i) => <p key={i}>{line}</p>)}
                {m.who === "bot" && m.ai && <small>AI answer. Check the policy page for anything important.</small>}
                {m.handoff && (
                  <div className="chat-handoff">
                    {wa && <a className="btn btn-dark" href={wa} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>}
                    {site.email && <a className="btn btn-ghost" href={`mailto:${site.email}`}>Email us</a>}
                  </div>
                )}
              </div>
            ))}

            {tracking && (
              <form className="chat-track" onSubmit={track}>
                <label>Order number
                  <input name="orderId" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={24} required placeholder="SZ…" />
                </label>
                <label>Phone number on the order
                  <input name="phone" inputMode="tel" autoComplete="tel" maxLength={17} required placeholder="10-digit mobile" />
                </label>
                <button className="btn btn-dark" type="submit" disabled={busy}>{busy ? "Checking…" : "Show my order"}</button>
                {trackError && <p className="chat-error" role="alert">{trackError}</p>}
                {trackResult && !trackResult.found && (
                  <p className="chat-error" role="alert">We could not find an order with those details. Check both and try again.</p>
                )}
                {trackResult?.found && (
                  <div className="chat-order">
                    <strong>{trackResult.statusLabel}</strong>
                    <p>{trackResult.statusText}</p>
                    <ul>
                      {trackResult.items.map((i, k) => <li key={k}>{i.brand} {i.title}, size {i.size}</li>)}
                    </ul>
                    <p className="muted">Placed {trackResult.placedOn}. Total {inr(trackResult.total)}.</p>
                  </div>
                )}
              </form>
            )}
            {busy && !tracking && <div className="chat-msg chat-bot chat-wait" aria-hidden="true">Thinking…</div>}
          </div>

          <div className="chat-chips">
            {CHIPS.map((c) => (
              <button key={c.intent} type="button" className="chat-chip" onClick={() => chip(c.intent, c.label)}>{c.label}</button>
            ))}
          </div>

          <form className="chat-form" onSubmit={send}>
            <label className="sr-only" htmlFor={`${panelId}-q`}>Your question</label>
            <input
              id={`${panelId}-q`}
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              autoComplete="off"
              placeholder="Ask about shipping, returns, sizes…"
            />
            <button className="btn" type="submit" disabled={busy || !text.trim()}>Send</button>
          </form>
          <p className="chat-fine">Do not share card numbers or passwords here.</p>
        </section>
      )}
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Confetti } from "./Confetti";

type Props = { title: string; code: string; label: string; endsAt?: string };

/**
 * The seasonal offer at the very top of the home page. Tap the code to copy it.
 * It hides itself once the offer ends (the page is built ahead of time), and the server refuses the code after that too.
 * No countdown: just the end date, in words.
 */
export function FestiveBand({ title, code, label, endsAt }: Props) {
  const [over, setOver] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (endsAt && Date.now() > new Date(endsAt).getTime()) setOver(true);
  }, [endsAt]);
  if (over) return null;

  return (
    <section className="festive" id="ny-offer" aria-label={title}>
      <Confetti className="festive-confetti" />
      <Confetti className="festive-confetti cf-flip" />
      <div className="wrap festive-in">
        <p className="festive-year" aria-hidden="true">2027</p>
        <p className="festive-text">
          <strong>{title}</strong>
          <span>{label}.</span>
        </p>
        <button
          type="button"
          className="festive-code"
          onClick={() => { navigator.clipboard?.writeText(code).then(() => setCopied(true)).catch(() => {}); }}
          aria-label={copied ? `Code ${code} copied` : `Copy code ${code}`}
        >
          <span className="festive-code-text">{code}</span>
          <span className="festive-copy" aria-hidden="true">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </section>
  );
}

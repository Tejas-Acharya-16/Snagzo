"use client";

import { useState } from "react";
import { FlawMarks, flawLabel, flawRest } from "./FlawMarks";
import { FixOption } from "./FixOption";
import { FlawWhere, SizeCompare } from "./FlawScale";
import { GRADES, inr } from "@/lib/pricing";
import { imageUrl, offOf, priceOf, type Product } from "@/lib/products";

/**
 * The flaw, explained right under the price and before "Add to bag": what it is, how big,
 * inside or outside, a zoomed thumbnail with the red ring, and the full close-up on tap.
 */
export function FlawBox({ p }: { p: Product }) {
  const [open, setOpen] = useState<number | null>(null);
  const [marks, setMarks] = useState(true);
  const g = GRADES[p.grade];
  const openDefect = open === null ? null : p.defects[open];
  const sameImage = openDefect ? p.defects.filter((d) => d.image === openDefect.image) : [];

  return (
    <section className="flawbox" aria-labelledby="flaw-h">
      <div className="flawbox-head">
        <h2 id="flaw-h">About the flaw</h2>
        <span className={`grade-chip grade-${p.grade}`}>{g.label}</span>
      </div>
      <p className="flawbox-why">
        {offOf(p) !== null ? <>Why it is {offOf(p)}% off.</> : <>Why it costs {inr(priceOf(p))}.</>} Everything else is the brand&apos;s quality.
      </p>
      <ul className="flaw-rows">
        {p.defects.map((d, i) => (
          <li key={i}>
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {d.at ? (
                <FlawWhere p={p} at={d.at} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="flaw-thumb" src={imageUrl(p, p.images[d.image] ?? p.images[0] ?? "")} alt="" width={56} height={70} loading="lazy" />
              )}
              <span className="flaw-text">
                <span className={`side side-${d.side}`}>{d.side === "inside" ? "Inside, not seen when worn" : "Outside"}</span>
                <strong className="flaw-what">{flawLabel(d.note)}</strong>
                {flawRest(d.note) && <span className="flaw-note">{flawRest(d.note)}</span>}
              </span>
              <span className="flaw-see">{open === i ? "Hide" : "See it"}</span>
            </button>
            <SizeCompare note={d.note} />
          </li>
        ))}
      </ul>
      <FixOption p={p} />
      {openDefect && (
        <figure className="flawbox-photo">
          <div className="flaw-photo-frame" style={{ aspectRatio: `1 / ${p.aspect}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl(p, p.images[openDefect.image] ?? "")} alt={`${p.title}: close-up of the flaw. ${openDefect.note}`} width={960} height={Math.round(960 * p.aspect)} />
            {marks && <FlawMarks marks={sameImage} aspect={p.aspect} grade={p.grade} numbered={sameImage.length > 1} />}
            <button type="button" className="marks-toggle" aria-pressed={!marks} onClick={() => setMarks(!marks)}>
              {marks ? "Hide mark" : "Show mark"}
            </button>
          </div>
          <figcaption className="dmap-note">{openDefect.note}</figcaption>
        </figure>
      )}
    </section>
  );
}

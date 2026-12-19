"use client";

import { useState } from "react";
import { DefectMap, type MapDefect } from "./DefectMap";
import { GRADES, GRADE_ORDER, inr, priceFor, type Grade } from "@/lib/pricing";

const EXAMPLE_MRP = 2499;

const FLAWS: Record<Grade, MapDefect[]> = {
  small: [{ x: 17, y: 43, note: "Snag about 4 mm on the outer side of the left cuff." }],
  medium: [{ x: 61, y: 33, note: "Faded mark about 2 cm on the right chest, near the pocket." }],
  large: [
    { x: 40, y: 50, note: "Ink-coloured stain about 4 cm across on the left front panel." },
    { x: 64, y: 88, note: "Tear about 1 cm at the bottom hem, right side." },
  ],
};

export function HeroExplorer() {
  const [grade, setGrade] = useState<Grade>("medium");
  const low = priceFor(EXAMPLE_MRP, GRADES[grade].max);
  const high = priceFor(EXAMPLE_MRP, GRADES[grade].min);

  return (
    <div className="tag" aria-label="Example: how a flaw grade sets the price">
      <span className="tag-hole" aria-hidden="true" />
      <p className="tag-title">Example piece, tag price {inr(EXAMPLE_MRP)}</p>

      <DefectMap key={grade} src="/sample/shirt-white.svg" alt="Illustration of a white shirt" aspect={1.2} defects={FLAWS[grade]} grade={grade} />

      <fieldset className="seg">
        <legend className="sr-only">Flaw grade</legend>
        {GRADE_ORDER.map((g) => (
          <label key={g} className={g === grade ? "seg-on" : ""}>
            <input type="radio" name="hero-grade" value={g} checked={g === grade} onChange={() => setGrade(g)} />
            <span className="seg-main">{GRADES[g].label.replace(" flaw", "")}</span>
            <span className="seg-sub">{GRADES[g].min}–{GRADES[g].max}% off</span>
          </label>
        ))}
      </fieldset>

      <p className="tag-price" aria-live="polite">
        <s>{inr(EXAMPLE_MRP)}</s> <span className="tag-now">{inr(low)} to {inr(high)}</span>
        <span className="tag-off">{GRADES[grade].min} to {GRADES[grade].max}% off the price on the tag</span>
      </p>
    </div>
  );
}

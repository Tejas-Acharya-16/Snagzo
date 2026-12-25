"use client";

/** − n + for how many of one size. Buttons, not a free text box, so it stays inside 1 and max. */
export function QtyStepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" className="qty-btn" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="One fewer">−</button>
      <output className="qty-n" aria-live="polite" aria-label={`Quantity ${value}`}>{value}</output>
      <button type="button" className="qty-btn" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="One more">+</button>
    </div>
  );
}

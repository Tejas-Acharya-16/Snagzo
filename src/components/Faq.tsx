import { HOME_FAQ, type FaqItem } from "@/content/faq";

/** Questions as open-and-close rows. The answer text is the same text the FAQ markup carries. */
export function Faq({ items = HOME_FAQ }: { items?: FaqItem[] }) {
  return (
    <div className="faq">
      {items.map((i) => (
        <details key={i.q}>
          <summary>{i.q}</summary>
          <p>{i.a}</p>
        </details>
      ))}
    </div>
  );
}

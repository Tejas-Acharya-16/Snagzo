import { site } from "@/config/site";
import { FIXES } from "@/config/fixes";
import { PIECE_HOLD_MINUTES } from "@/lib/support/faq";

const EX = site.shipping.express;

const minFix = Math.min(...Object.values(FIXES).map((f) => f.price));

const ITEMS: { q: string; a: string }[] = [
  { q: "Are these original brand clothes?", a: "Yes. Every listing has a photo of the brand label. No first copies, no thrifted clothes." },
  { q: "Is the quality good?", a: "Yes. The brand's own fabric, stitching and fit, checked by hand. Only one small flaw, shown up close." },
  { q: "Why so cheap?", a: "Brands can't sell a piece with a flaw at full price. Small flaws are 70–80% off, medium 75–80%, large 80–90%." },
  { q: "Is there a guarantee?", a: "Yes, Snagzo's own: original brand, exactly as shown, and a 30-day stitch guarantee." },
  { q: "How fast is delivery?", a: `Within ${EX.minutes} minutes in ${EX.area}, ${site.shipping.karnatakaDays} in the rest of Karnataka. Check your pincode on any piece.` },
  { q: "Can I return a piece?", a: "Yes, if the size is wrong or a flaw was not shown. The flaw we showed is not a reason to return." },
  { q: "Can you fix the flaw for me?", a: `Often, yes, from ₹${minFix}. We fix it before it ships and send you a photo of the fixed piece.` },
  { q: "Will my size be right?", a: "Every listing has flat measurements in cm. Compare them with a piece you own." },
  { q: "How do I pay?", a: `UPI, card or netbanking. Your piece is held for ${PIECE_HOLD_MINUTES} minutes while you pay.` },
  { q: "Inside or outside flaw?", a: "Inside: nobody sees it when you wear it. Outside: it is on the face of the fabric." },
];

export function Faq() {
  return (
    <div className="faq">
      {ITEMS.map((i) => (
        <details key={i.q}>
          <summary>{i.q}</summary>
          <p>{i.a}</p>
        </details>
      ))}
    </div>
  );
}

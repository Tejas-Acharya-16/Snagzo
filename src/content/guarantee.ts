import { site } from "@/config/site";

const g = site.guarantee;

/** One source for the guarantee wording, used on the guarantee page, product pages, checkout and policies. */
export const GUARANTEE = {
  name: g.name,
  short: `Original brand, as shown, ${g.stitchDays}-day stitch guarantee`,
  points: [
    {
      h: "Original, guaranteed",
      brief: "Not original? Full refund, return shipping on us.",
      p: `Every piece is an original brand piece, with a photo of its label. If one is ever shown not to be original, you get a full refund and we pay the return shipping. Tell us within ${g.originalDays} days of delivery.`,
    },
    {
      h: "Exactly as shown",
      brief: `A flaw we did not show? Send it back within ${g.asShownDays} days.`,
      p: `If you find a flaw we did not show, a flaw clearly bigger than we said, a different size from the one listed, or a piece that does not match its photos, send it back within ${g.asShownDays} days of delivery for a full refund, return shipping on us.`,
    },
    {
      h: `${g.stitchDays}-day stitch guarantee`,
      brief: `A seam opens within ${g.stitchDays} days? We fix it free.`,
      p: `We check every seam, stitch, button and zip by hand before a piece goes online. If a seam opens or a stitch comes loose with normal wear within ${g.stitchDays} days of delivery, we repair it free or refund you. This does not cover the flaw we showed you, washing damage, or wear and tear.`,
    },
  ],
  fine: [
    "This is Snagzo's own guarantee. It is not the brand's warranty, and the brand's warranty does not apply to these pieces.",
    "The flaw we photographed and described is what the discount pays for, so it is not covered.",
    "To claim, write to us with your order number and photos. We reply within 48 hours.",
    "Repairs we make with \"Fix it before we ship\" are covered by the stitch guarantee too.",
    "Your rights under Indian consumer law are not affected.",
  ],
} as const;

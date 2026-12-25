/**
 * Everything the owner must set before launch lives here.
 * `null` means "not set yet": the site hides that piece instead of showing a blank,
 * and `npm run launch-check` lists what is still missing.
 */
/**
 * Test mode is only for the automated browser tests: it opens ordering with sample
 * pieces and a fake WhatsApp number. next.config.mjs refuses to build with it on Vercel.
 */
export const testMode = process.env.NEXT_PUBLIC_SNAGZO_TEST === "1";
/**
 * Preview mode builds a static copy of the site to show people (npm run preview:static).
 * Browsing, the bag and the checkout form work; nothing is sent anywhere and nobody can pay.
 */
export const previewMode = process.env.NEXT_PUBLIC_SNAGZO_PREVIEW === "1";

export const site = {
  name: "Snagzo",
  url: "https://snagzo.snagzoindia.workers.dev", // free Cloudflare address until a domain is bought
  tagline: "Branded clothes with one honest flaw.",
  /** DRAFT. The promise at the top of the home page (owner's words: "trust us, the best at what you pay, you will return"). */
  promise: { head: "Trust us. The best quality for what you pay.", sub: "Shop once, and you will be back." },
  /** DRAFT. Shown under the reviews: who the first buyers were. Honest about it, because they were friends and family. */
  reviewsNote: "Bought a piece? Rate it from your order page.", // DRAFT

  /** false: the site is a preview (drop alerts only). true: pieces can be reserved. */
  orderingOpen: testMode || previewMode,
  /** true while the catalogue still holds sample pieces. */
  showSamples: true,

  /** WhatsApp number in international format without +, e.g. "919812345678". */
  whatsapp: (testMode ? "919999999999" : null) as string | null,
  instagram: null as string | null, // handle without @
  email: null as string | null, // a public inbox such as hello@snagzo.in

  /** Required before real sales (Consumer Protection (E-Commerce) Rules, 2020). */
  legalName: "Tejas" as string | null, // DRAFT: as the owner sent it on 24 Dec; use the full legal name if it differs
  address: "No. 34/A, near Bangalore One, Mallasandra, T. Dasarahalli, Bengaluru 560057" as string | null,
  gstin: null as string | null,
  grievanceOfficer: null as { name: string; role: string; phone: string; email: string } | null,

  /** Business rules the owner decides. Shown on the shipping and bag pages. */
  shipping: {
    flat: 70,
    freeAbove: 999,
    cities: "Bengaluru and the rest of Karnataka first, India-wide after",
    /**
     * DRAFT: 120-minute delivery inside Bengaluru (pincodes starting 560), by a same-day bike courier.
     * hours: when a paid order still goes out at once; later orders leave first thing next morning.
     */
    express: { minutes: 120, area: "Bengaluru", pincodePrefixes: ["560"], hours: "9 am and 9 pm" },
    /** DRAFT: the rest of Karnataka, and India once onlyKarnataka is off */
    karnatakaDays: "1 to 3 days",
    indiaDays: "3 to 6 days",
    /** DRAFT: deliver only to Karnataka pincodes (56xxxx to 59xxxx) at first */
    onlyKarnataka: true as boolean,
  },
  payment: "Online through Razorpay (UPI, cards, netbanking, wallets), or cash on delivery where it is available",
  /**
   * Cash on delivery. Many first-time buyers in India only order from a new shop with COD.
   * DRAFT: off until you set it up with your courier (they collect the cash; there is a fee).
   */
  cod: false as boolean,
  /** DRAFT: extra charge for cash on delivery, shown before the order is placed */
  codFee: 49,
  /** Set true only after the policy pages were checked and approved by the owner. */
  policiesReviewed: false,
  returns: {
    windowDays: 7, // DRAFT: days after delivery (raised from 3 to match the guarantee; most big Indian stores give 7 or more)
    refundDays: 7, // working days to refund after we receive the piece
    summary:
      "The flaw we photographed is not a reason to return. Wrong size sent, a flaw we did not show, or a piece that does not match its photos is.",
  },
  /**
   * The Snagzo Guarantee: Snagzo's own promise, NOT the brand's warranty.
   * DRAFT: every number is a commitment the owner must be able to keep. Once published,
   * a guarantee is a promise buyers can hold Snagzo to under consumer law.
   */
  guarantee: {
    name: "Snagzo Guarantee",
    /** a piece proven not to be original: full refund, return shipping paid by Snagzo */
    originalDays: 30,
    /** a flaw we did not show, wrong size, or not matching the photos: full refund */
    asShownDays: 7,
    /** a seam opens or a stitch comes loose with normal wear (not the flaw we showed): free repair or refund */
    stitchDays: 30,
  },
} as const;

export type Site = typeof site;

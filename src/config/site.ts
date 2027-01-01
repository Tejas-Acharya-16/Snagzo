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

  /**
   * false: buyers can fill a bag but not pay. true: checkout takes orders. On the live store it turns on when the
   * NEXT_PUBLIC_SNAGZO_ORDERING is "1". `npm run cf:build` (the Cloudflare deploy build) sets it: the owner opened checkout
   * on 25 Dec 2026 with the Supabase and Razorpay secrets in place. Remove it from cf:build to close checkout again.
   */
  orderingOpen: testMode || previewMode || process.env.NEXT_PUBLIC_SNAGZO_ORDERING === "1",
  /** true while the catalogue still holds sample pieces. */
  showSamples: true,
  /**
   * true: sample pieces stay on the site as examples but show as sold out, so only real pieces can be bought.
   * Test mode ignores this, because the browser tests order sample pieces.
   */
  samplesSoldOut: true as boolean,

  /** WhatsApp number in international format without +, e.g. "919812345678". */
  whatsapp: (testMode ? "919999999999" : null) as string | null,
  /**
   * DRAFT, OFF: shows the "Send my order updates on WhatsApp" box at checkout. Turn on only together with the
   * Cloudflare secrets in docs/WHATSAPP.md (WHATSAPP_ON=1 and the Meta keys), after the templates are approved.
   */
  whatsappUpdates: false as boolean,
  instagram: "snagzoindia" as string | null, // handle without @. The owner sent @snagzoindia on 30 Dec.
  email: "tp5063144@gmail.com" as string | null, // owner's inbox, sent 25 Dec. Switch to an @snagzo address once a domain is bought.

  /** Required before real sales (Consumer Protection (E-Commerce) Rules, 2020). */
  legalName: "Tejas" as string | null, // DRAFT: as the owner sent it; use the full legal name if it differs
  address: "Bengaluru, Karnataka" as string | null, // DRAFT: owner sent "Bangalore" on 25 Dec. The rules expect the full address; he sent it on 24 Dec (PR #23).
  gstin: null as string | null,
  /** phone: null until the owner sends a WhatsApp or phone number; the site then shows email only. */
  grievanceOfficer: { name: "Tejas", role: "Founder", phone: null, email: "tp5063144@gmail.com" } as { name: string; role: string; phone: string | null; email: string } | null,

  /**
   * Weekly drops. Owner, 25 Dec 2026: "every friday the new stocks comes". His "by Sunday it will be sold" is not
   * known yet; he picked this wording (25 Dec): "New drop every Friday. Limited pieces in each size. Order early to get yours."
   * No countdown (rule: no countdown timers). weekday: 0 Sunday ... 5 Friday, India time.
   */
  drops: { active: true as boolean, weekday: 5, dayName: "Friday", first: "2027-01-01" },

  /**
   * DRAFT: "Only 2 left in size M" shows on a size the owner has several of, once his private count on /admin
   * (Stock) is between 1 and this number. With no count entered, nothing shows. Never a made-up number.
   */
  lowStockAt: 3,

  /**
   * DRAFT (owner, 25 Dec 2026: "same size more quantities option"): the most a buyer can take of one size the owner
   * has several of. One-of-a-kind pieces stay at 1. His private count on /admin lowers it further when it is smaller.
   */
  maxPerSize: 5,

  /** Business rules the owner decides. Shown on the shipping and bag pages. */
  shipping: {
    flat: 0, // owner, 25 Dec: free delivery on every order (was 70, free above 999)
    freeAbove: 999,
    cities: "Bengaluru and the rest of Karnataka first, India-wide after",
    /**
     * DRAFT: 120-minute delivery inside Bengaluru (pincodes starting 560), by a same-day bike courier.
     * hours: when a paid order still goes out at once; later orders leave first thing next morning.
     */
    express: { minutes: 120, area: "Bengaluru", pincodePrefixes: ["560"], hours: "9 am and 9 pm", lastHour: 21 },
    /** DRAFT: the rest of Karnataka, and India once onlyKarnataka is off */
    karnatakaDays: "1 to 3 days",
    indiaDays: "3 to 6 days",
    /** The last day of each range above, for the "Get it by" date (keep in step with the text). */
    karnatakaMaxDays: 3,
    indiaMaxDays: 6,
    /** DRAFT: deliver only to Karnataka pincodes (56xxxx to 59xxxx) at first */
    onlyKarnataka: true as boolean,
  },
  payment: "Online through Razorpay (UPI, cards, netbanking, wallets), or cash on delivery where it is available",
  /**
   * Cash on delivery. Many first-time buyers in India only order from a new shop with COD.
   * On since 25 Dec 2026 (owner's call). The owner or his delivery person collects the cash.
   * One open cash-on-delivery order per phone at a time (src/lib/server/orders.ts).
   */
  cod: true as boolean,
  /** Extra charge for cash on delivery, shown before the order is placed (owner left the amount to us: ₹49). */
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

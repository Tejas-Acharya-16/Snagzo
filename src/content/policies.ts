import { site } from "@/config/site";
import { inr } from "@/lib/pricing";
import { shippingSentence } from "@/lib/shippingText";

export type Policy = { title: string; intro: string; sections: { h: string; id?: string; p: string[] }[] };

const s = site;

export const POLICIES: Record<string, Policy> = {
  shipping: {
    title: "Shipping",
    intro: "Where we ship, what it costs and how long it takes.",
    sections: [
      { h: "Where", p: [`${s.shipping.cities}.`] },
      { h: "Cost", p: [`${shippingSentence()} The bag shows the exact amount before you send your list.`] },
      { h: "Time", p: [
        `Bengaluru (pincodes starting ${s.shipping.express.pincodePrefixes.join(", ")}): delivered within ${s.shipping.express.minutes} minutes of payment, for orders paid between ${s.shipping.express.hours}. Orders paid later go out first thing the next morning.`,
        `Rest of Karnataka: ${s.shipping.karnatakaDays}. We send every order out the day it is paid.`,
        `We send you the tracking details by SMS, WhatsApp or email. If you chose "Fix it before we ship", we send you a photo of the fixed piece before it leaves.`,
      ] },
      { h: "Payment", p: [`${s.payment}. The full amount, including delivery and any cash-on-delivery fee, is shown before you pay.`] },
    ],
  },
  returns: {
    title: "Returns and refunds",
    intro: "Every piece has a flaw that we show. These rules say what you can return and what you cannot.",
    sections: [
      { h: "You can return a piece if", p: ["We sent the wrong size or the wrong piece.", "It has a flaw that is not in the photos, or a flaw that is clearly bigger than we described.", "It does not match its photos in some other way."] },
      { h: "You cannot return a piece for", p: ["The flaw we photographed and described. That is what the discount pays for."] },
      { h: "How", p: [`Write to us (WhatsApp or email, with your order number) within ${s.returns.windowDays} days of delivery, with photos of the problem. A short video of opening the parcel helps us settle it faster, but you do not need one.`, "We arrange the pickup or tell you where to send it back. When the mistake is ours, we pay the return shipping."] },
      { h: "Refund", p: [`We refund to the way you paid within ${s.returns.refundDays} working days after the piece reaches us and we check it.`, ...(s.cod ? [`Cash-on-delivery orders are refunded by UPI to a number you give us. The ₹${s.codFee} cash-on-delivery fee is refunded too when the mistake is ours.`] : [])] },
      { h: "Snagzo Guarantee", p: [`On top of this policy, every piece has the Snagzo Guarantee: original brand (${s.guarantee.originalDays} days), exactly as shown (${s.guarantee.asShownDays} days) and a ${s.guarantee.stitchDays}-day stitch guarantee. It is Snagzo's own promise, not the brand's warranty. See the Snagzo Guarantee page for the full terms.`] },
    ],
  },
  privacy: {
    title: "Privacy",
    intro: "This site collects very little. This page says what, in plain words.",
    sections: [
      { h: "On this website", p: ["There are no shopper accounts, no cookies and no ads. Fonts and pictures load from this site only.", "We count visits so we know which pieces people look at and where shopping gets stuck. Each page you open sends this site the page address and the site you came from, if any. A few steps send a one-word note the same way: adding a piece to the bag, pressing Pay, closing the payment window, a failed payment, or a pincode we do not deliver to yet. Nothing you type is sent with them. To count you once a day, your internet address and browser name are turned into a one-way code that is mixed with a random value we make new every day and delete after two days. Your address itself is never stored, nothing is saved on your device, no other company is involved, and you cannot be followed from one day to the next. If your browser asks sites not to track you (Global Privacy Control or Do Not Track), you are not counted.", "Your bag, the pieces you save or opened lately, your last delivery address and the order numbers you placed are kept in your own browser (local storage) so they are still there when you come back. We cannot see them. Clear your browser data and they are gone."] },
      { h: "Orders", p: ["To deliver an order we need your name, phone number and address; email is optional. We use them only to process, deliver and support your order, and to check that first-order offers are used once.", "Payments are handled by Razorpay. We never see or store your card, UPI or bank details. We keep order details for as long as the law asks us to keep sales records, then delete them.", "Your address can be saved in your own browser to make the next checkout faster. It is not sent anywhere until you place an order."] },
      { h: "Fit Studio", p: ["When you type your height and weight to see how a piece fits, they are sent to our server to work out the fit, used for that one answer and not saved, logged or linked to you. Nothing is saved on your device either."] },
      { h: "See it on me (photo try-on)", p: ["Only if you tick the box yourself: your photo is shrunk in your browser (which also removes location and camera details), sent to our server and on to our try-on service, which runs on Hugging Face's servers, to make one picture of you in the piece. The photo and the picture are not saved or logged by Snagzo, and the try-on service does not keep them. The picture is shown only to you, in your browser. You must be 18 or older to use it. Use a photo of yourself only."] },
      { h: "Friday drop alerts", p: ["If you turn them on, your browser gives us a push address (made by your browser's maker, such as Google, Apple or Mozilla) and we keep it with the sizes you picked, so we can send one notification on drop days. We do not ask for or keep your name, number or email for this. Turn them off on the home page, or block notifications for Snagzo in your browser, and we delete the address when your browser's push service tells us it is gone."] },
      { h: "On WhatsApp", p: ["When you message us, we see your phone number and what you write. We use it only to answer you. WhatsApp's own privacy terms apply to the chat itself."] },
      { h: "Your rights", p: ["You can ask us what we hold about you and ask us to delete it, unless the law says we must keep it. Write to us on WhatsApp or by email."] },
      { h: "Changes", p: ["If we add anything else that handles your data, we will update this page first and say what changed. Last change, December 2026: we added Fit Studio, photo try-on and Friday drop alerts as described above. Before that, December 2026: we started counting visits and the checkout steps."] },
    ],
  },
  terms: {
    title: "Terms of sale",
    intro: "The short version of how buying from Snagzo works.",
    sections: [
      { h: "One of a kind", p: ["Most pieces are a single item. Adding to a bag does not hold a piece. When you start paying, single pieces are held for you for 15 minutes. A piece is yours once the payment succeeds, or once a cash-on-delivery order is placed.", "A few styles come in several sizes with more than one of each size. Their page shows a size picker, and a size stays on sale until it runs out."] },
      { h: "Sold as photographed", p: ["Pieces are sold as shown in the photos, with the flaws marked on them. Colours can look a little different on different screens."] },
      { h: "Prices", p: ["The price shown is the price of the piece. Shipping is added as shown in the bag. The price on the original tag is printed on the tag of that piece and is shown so you can see the discount."] },
      { h: "Brands", p: ["Snagzo is not connected to any brand named on this site. We use a brand name only to say whose piece it is. We sell original pieces only."] },
      { h: "Fix it before we ship", id: "fixes", p: [
        "For some flaws you can choose a paid fix at the time of buying: trimming a loose thread, easing a snag back, re-stitching a seam, sewing on a button, darning a small hole, or spot cleaning a stain. The price is shown before you choose, and nothing is added unless you tick the box.",
        "We fix the piece before it leaves and send you a photo of it first.",
        "Darning closes a hole but can be seen up close. Spot cleaning helps many stains but not all; if a stain does not get better, we refund the fix fee. If we find we cannot do a fix you paid for, we tell you and refund the fee before shipping.",
        "Stitching we do is covered by the 30-day stitch guarantee. The piece keeps its price and grade after a fix; the fix fee is separate and is not discounted by offers or codes.",
      ] },
      { h: "Guarantee and warranty", p: ["The brand's warranty does not apply to these pieces. Snagzo gives its own guarantee instead, described on the Snagzo Guarantee page. It does not limit your rights under Indian consumer law."] },
      { h: "Disputes", p: ["These terms follow Indian law. Please contact us first at the details on the complaints page. We will try to fix it before anything else."] },
    ],
  },
  grievance: {
    title: "Complaints",
    intro: "If something went wrong, tell us. This is who to tell and how fast we answer.",
    sections: [
      {
        h: "Grievance officer",
        p: s.grievanceOfficer
          ? [`${s.grievanceOfficer.name}, ${s.grievanceOfficer.role}.`, `${s.grievanceOfficer.phone ? `Phone: ${s.grievanceOfficer.phone}. ` : ""}Email: ${s.grievanceOfficer.email}.`]
          : ["The grievance officer's name and contact details are added here before the first sale."],
      },
      { h: "How fast", p: ["We acknowledge every complaint within 48 hours and aim to resolve it within one month."] },
      { h: "If you are not satisfied", p: ["You can also contact the National Consumer Helpline (consumerhelpline.gov.in)."] },
    ],
  },
};

export const POLICY_SLUGS = Object.keys(POLICIES);

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBag } from "@/lib/useBag";
import { getProduct, imageUrl, priceOf, type Product } from "@/lib/products";
import { inr } from "@/lib/pricing";
import { groupIds, pieces } from "@/lib/qty";
import { quoteCart, type CartQuote, type PaymentMethod } from "@/lib/cart";
import { ADDR_KEY, AddressSchema, STATES, deliverable } from "@/lib/address";
import { etaFor, isExpress } from "@/lib/delivery";
import { funnelStep } from "@/lib/funnel";
import { offers, liveCoupons } from "@/config/offers";
import { fixFor } from "@/lib/fixes";
import { previewMode, site } from "@/config/site";
import { PriceSummary } from "./PriceSummary";
import { REF_KEY } from "./RefCapture";
import { sizeLabel } from "@/lib/sizeNumber";

type Methods = { prepaid: boolean; cod: boolean; demo: boolean };
type Issues = Record<string, string>;
type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: () => void) => void };

const EMPTY = { name: "", phone: "", email: "", line1: "", line2: "", city: "", state: "Karnataka", pincode: "" };

function loadRazorpay(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Razorpay did not load")));
    s.onerror = () => reject(new Error("Could not load the payment window. Check your connection."));
    document.body.appendChild(s);
  });
}

async function post<T>(url: string, body: unknown, extra: Record<string, string> = {}): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...extra }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

/** One key per version of the order: tapping again, or retrying on a bad network, reuses it and gets the same order back. */
function newKey(): string {
  try { return crypto.randomUUID(); } catch { return `k-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`; }
}

export function CheckoutView() {
  const idem = useRef<{ body: string; key: string } | null>(null);
  const keyFor = (b: unknown) => {
    const text = JSON.stringify(b);
    if (idem.current?.body !== text) idem.current = { body: text, key: newKey() };
    return idem.current.key;
  };
  const bag = useBag();
  const router = useRouter();
  const items = useMemo(() => bag.ids.map((id) => getProduct(id)).filter((p): p is Product => Boolean(p)), [bag.ids]);

  const [addr, setAddr] = useState(EMPTY);
  const [waUpdates, setWaUpdates] = useState(false); // never pre-ticked
  const [issues, setIssues] = useState<Issues>({});
  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("prepaid");
  const [methods, setMethods] = useState<Methods | null>(null);
  const [serverQuote, setServerQuote] = useState<CartQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoOrder, setDemoOrder] = useState<string | null>(null);
  const [previewDone, setPreviewDone] = useState(false);
  const errRef = useRef<HTMLParagraphElement>(null);

  // remember the address on this device only, and pick up a friend's referral code
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ADDR_KEY) ?? "null") as Partial<typeof EMPTY> | null;
      if (saved && typeof saved === "object") setAddr((a) => ({ ...a, ...Object.fromEntries(Object.entries(saved).filter(([k, v]) => k in EMPTY && typeof v === "string")) }));
      const ref = localStorage.getItem(REF_KEY);
      if (ref) { setCodeInput(ref); setCode(ref); }
    } catch { /* storage blocked */ }
  }, []);

  // the server's price is the only one that counts; the browser's is a preview
  const phoneOk = /^[6-9]\d{9}$/.test(addr.phone);
  useEffect(() => {
    if (!bag.ready || items.length === 0) return;
    if (previewMode) { setMethods({ prepaid: true, cod: site.cod, demo: false }); return; }
    let live = true;
    post<{ quote?: CartQuote; methods?: Methods; unavailable?: string[]; error?: string }>("/api/quote", {
      ids: items.map((p) => p.id), code, payment, fixes: bag.fixes, phone: phoneOk ? addr.phone : undefined,
    }).then(({ ok, data }) => {
      if (!live) return;
      if (ok && data.quote && data.methods) {
        setServerQuote(data.quote);
        setMethods(data.methods);
        if (data.unavailable?.length) {
          data.unavailable.forEach((id) => bag.remove(id));
          setError("Some pieces were just bought by someone else and were taken out of your bag.");
        }
        if (!data.methods.prepaid && data.methods.cod) setPayment("cod");
      } else {
        setError(data.error ?? "Could not load prices. Please refresh.");
        if (data.unavailable?.length) data.unavailable.forEach((id) => bag.remove(id));
      }
    }).catch(() => live && setError("You seem to be offline. Check your connection."));
    return () => { live = false; };
  }, [bag, bag.ready, items, code, payment, bag.fixes, phoneOk ? addr.phone : ""]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = serverQuote ?? quoteCart(items, { code, payment, fixes: bag.fixes });
  // the server holds only one-of-a-kind pieces while the buyer pays; sizes the owner has several of are never held
  const holdsPieces = items.some((p) => p.stock !== "many");
  const anyFix = items.some((p) => bag.wantsFix(p.id) && fixFor(p));

  if (!bag.ready) return <p className="muted">Loading…</p>;
  if (!site.orderingOpen) {
    return (
      <div className="empty">
        <h2>Checkout opens very soon.</h2>
        <p>We are switching on payments now. Your bag is saved on this phone, so come back in a little while and pay from here. Nothing has been charged.</p>
        <div className="actions"><Link className="btn" href="/bag">Back to your bag</Link><Link className="btn btn-ghost" href="/">Keep looking</Link></div>
      </div>
    );
  }
  if (items.length === 0 && !demoOrder) {
    return (
      <div className="empty"><h2>Your bag is empty.</h2><p>Add a piece first, then come back here to pay.</p><Link className="btn" href="/men">Shop men</Link></div>
    );
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = k === "pincode" || k === "phone" ? e.target.value.replace(/\D/g, "") : e.target.value;
    const next = { ...addr, [k]: value };
    // a full pincode fills what it already tells us: Karnataka pincodes start 56 to 59, and Bengaluru ones are listed
    if (k === "pincode" && /^\d{6}$/.test(value)) {
      if (/^5[6-9]/.test(value)) next.state = "Karnataka";
      if (!addr.city.trim() && isExpress(value)) next.city = "Bengaluru";
      if (!deliverable(value)) funnelStep("area_blocked");
    }
    setAddr(next);
    if (issues[k]) setIssues({ ...issues, [k]: "" });
  };

  const field = (k: keyof typeof EMPTY, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={`field${issues[k] ? " bad" : ""}`}>
      <span>{label}</span>
      <input value={addr[k]} onChange={set(k)} aria-invalid={Boolean(issues[k])} aria-describedby={issues[k] ? `e-${k}` : undefined} {...extra} />
      {issues[k] && <small id={`e-${k}`} className="field-err">{issues[k]}</small>}
    </label>
  );

  function showError(msg: string) {
    setError(msg);
    setTimeout(() => errRef.current?.focus(), 0);
  }

  async function finish(orderId: string) {
    bag.clear();
    router.push(`/order?id=${encodeURIComponent(orderId)}`);
  }

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!deliverable(addr.pincode)) {
      setIssues({ ...issues, pincode: site.shipping.onlyKarnataka ? "We deliver in Karnataka for now (pincodes 56 to 59)." : "Enter a 6-digit pincode." });
      return showError("Please check the highlighted fields.");
    }
    if (previewMode) {
      const check = AddressSchema.safeParse(addr);
      if (!check.success) {
        setIssues(Object.fromEntries(check.error.issues.map((i) => [String(i.path[0]), i.message])));
        return showError("Please check the highlighted fields.");
      }
      setPreviewDone(true);
      return;
    }
    funnelStep("pay_click");
    setBusy(true);
    try { localStorage.setItem(ADDR_KEY, JSON.stringify({ ...addr })); } catch { /* fine */ }
    // a code that does not apply to this cart is dropped, so it can never block paying
    const usableCode = code && !q.codeError && !quoteCart(items, { code, payment, fixes: bag.fixes }).codeError ? code : "";
    if (code && !usableCode) { setCode(""); setCodeInput(""); }
    const checkoutBody = { ids: items.map((p) => p.id), code: usableCode, payment, fixes: bag.fixes, address: addr, ...(site.whatsappUpdates && waUpdates ? { waUpdates: true } : {}) };
    const { ok, data } = await post<{
      orderId?: string; next?: "razorpay" | "demo" | "done"; razorpay?: { keyId: string; orderId: string; amount: number };
      error?: string; issues?: { field: string; message: string }[]; unavailable?: string[];
    }>("/api/checkout", checkoutBody, { "Idempotency-Key": keyFor(checkoutBody) });

    if (!ok || !data.orderId) {
      setBusy(false);
      if (data.issues) setIssues(Object.fromEntries(data.issues.map((i) => [i.field.replace(/^address\./, ""), i.message])));
      if (data.unavailable?.length) data.unavailable.forEach((id) => bag.remove(id));
      if (usableCode && data.error && /\b(needs a cart|first order only|not valid)\b/.test(data.error)) {
        setCode(""); setCodeInput("");
        return showError(`${data.error} We removed the code, so your total has no discount. Press Pay again to continue.`);
      }
      return showError(data.error ?? "Could not place the order. Please try again.");
    }

    if (data.next === "done") return finish(data.orderId);
    if (data.next === "demo") { setBusy(false); setDemoOrder(data.orderId); return; }

    try {
      const Razorpay = await loadRazorpay();
      const orderId = data.orderId;
      const rzp = new Razorpay({
        key: data.razorpay!.keyId,
        amount: data.razorpay!.amount,
        currency: "INR",
        name: "Snagzo",
        description: pieces(items.length),
        order_id: data.razorpay!.orderId,
        prefill: { name: addr.name, contact: addr.phone, email: addr.email || undefined },
        notes: { snagzo_order: orderId },
        theme: { color: "#0D100E" },
        handler: async (resp: RazorpayResponse) => {
          const v = await post<{ error?: string }>("/api/payment/verify", { orderId, ...resp });
          if (v.ok) return finish(orderId);
          setBusy(false);
          showError(`${v.data.error ?? "We could not confirm the payment."} If money was taken, it is safe: write to us with order ${orderId}.`);
        },
        modal: { ondismiss: () => { funnelStep("pay_closed"); setBusy(false); showError(holdsPieces ? "Payment window closed. One-of-a-kind pieces stay held for 15 minutes, so you can try again." : "Payment window closed. You can try again."); } },
      });
      rzp.on("payment.failed", () => { funnelStep("pay_failed"); setBusy(false); showError("The payment did not go through. No money was taken. Try another method."); });
      rzp.open();
    } catch (err) {
      setBusy(false);
      showError(err instanceof Error ? err.message : "Could not open the payment window.");
    }
  }

  async function payDemo() {
    if (!demoOrder) return;
    setBusy(true);
    const v = await post<{ error?: string }>("/api/payment/verify", { orderId: demoOrder, demo: true });
    if (v.ok) return finish(demoOrder);
    setBusy(false);
    showError(v.data.error ?? "Test payment failed.");
  }

  const couponHelp = liveCoupons();
  // what the codes are measured against: the pieces after the multi-buy offer (src/lib/cart.ts)
  const codeBase = q.itemsTotal - q.multiBuy;

  return (
    <form className="checkout" onSubmit={placeOrder} noValidate>
      <div className="co-main">
        <section aria-labelledby="addr-h" className="co-step">
          <h2 id="addr-h"><span className="step-n" aria-hidden="true">1</span> Delivery address</h2>
          <div className="fields">
            {field("name", "Full name", { autoComplete: "name", required: true })}
            {field("phone", "Mobile number", { autoComplete: "tel-national", inputMode: "numeric", maxLength: 10, required: true, placeholder: "10 digits" })}
            {site.whatsappUpdates && (
              <label className="check-row wa-optin">
                <input type="checkbox" checked={waUpdates} onChange={(e) => setWaUpdates(e.target.checked)} />
                <span>Send my order updates on WhatsApp to this number (packed, shipped, delivered). You can reply STOP any time.</span>
              </label>
            )}
            {field("email", "Email (for the receipt, optional)", { autoComplete: "email", type: "email" })}
            {field("pincode", "Pincode", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6, required: true })}
            {(() => {
              const eta = etaFor(addr.pincode, anyFix);
              if (!eta) return null;
              return <p className={`eta eta-${eta.kind}`} role="status">{eta.by && <span className="eta-by">{eta.by}</span>}<strong>{eta.headline}</strong> {eta.detail}</p>;
            })()}
            {field("line1", "House, building, street", { autoComplete: "address-line1", required: true })}
            {field("line2", "Area, landmark (optional)", { autoComplete: "address-line2" })}
            {field("city", "City", { autoComplete: "address-level2", required: true })}
            <label className={`field${issues.state ? " bad" : ""}`}>
              <span>State</span>
              <select value={addr.state} onChange={set("state")} autoComplete="address-level1">
                {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
          {site.shipping.onlyKarnataka && <p className="muted small">We deliver in Karnataka for now. More states soon.</p>}
        </section>

        <section aria-labelledby="code-h" className="co-step">
          <h2 id="code-h"><span className="step-n" aria-hidden="true">2</span> Offers and coupons</h2>
          <div className="code-row">
            <label className="field">
              <span>Coupon or referral code</span>
              <input value={codeInput} onChange={(e) => { const v = e.target.value.toUpperCase(); setCodeInput(v); if (!v.trim()) { setCode(""); setError(null); } }} maxLength={24} autoCapitalize="characters" />
            </label>
            <button type="button" className="btn btn-ghost" onClick={() => setCode(codeInput.trim())}>Apply</button>
          </div>
          {code && q.codeError && <p className="field-err" role="status">{q.codeError} <button type="button" className="link-btn" onClick={() => { setCode(""); setCodeInput(""); setError(null); }}>Remove code</button></p>}
          {code && q.code && <p className="ok-msg" role="status">{q.codeLabel} applied. <button type="button" className="link-btn" onClick={() => { setCode(""); setCodeInput(""); }}>Remove</button></p>}
          <ul className="coupon-list">
            {couponHelp.map((c) => {
              const short = c.minSubtotal - codeBase;
              return (
                <li key={c.code}>
                  {short > 0 ? (
                    <p className="coupon-later">
                      <strong>{c.code}</strong> <span>{c.label}</span>
                      <small>Add {inr(short)} more to your bag to use it.</small>
                    </p>
                  ) : (
                    <button type="button" onClick={() => { setCodeInput(c.code); setCode(c.code); }}>
                      <strong>{c.code}</strong> <span>{c.label}</span> <small>Tap to apply</small>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {offers.multiBuy.active && <p className="muted small">{offers.multiBuy.label}: applied automatically. One code per order.</p>}
        </section>

        <section aria-labelledby="pay-h" className="co-step">
          <h2 id="pay-h"><span className="step-n" aria-hidden="true">3</span> Payment</h2>
          {methods === null ? (
            <p className="muted">Checking payment options…</p>
          ) : !methods.prepaid && !methods.cod ? (
            <p className="field-err">Payments are not open yet. Please check back soon.</p>
          ) : (
            <fieldset className="pay-opts">
              <legend className="sr-only">Choose how to pay</legend>
              {methods.prepaid && (
                <label className={payment === "prepaid" ? "on" : ""}>
                  <input type="radio" name="pay" checked={payment === "prepaid"} onChange={() => setPayment("prepaid")} />
                  <span><strong>Pay online</strong><small>UPI, cards, netbanking, wallets. Secured by Razorpay.{methods.demo ? " Test mode: no real money." : ""}</small></span>
                </label>
              )}
              {methods.cod && (
                <label className={payment === "cod" ? "on" : ""}>
                  <input type="radio" name="pay" checked={payment === "cod"} onChange={() => setPayment("cod")} />
                  <span><strong>Cash on delivery</strong><small>Pay {inr(site.codFee)} extra in cash when it arrives. UPI has no extra fee.</small></span>
                </label>
              )}
            </fieldset>
          )}
          {offers.bank.length > 0 && (
            <ul className="bank-offers">{offers.bank.map((b) => <li key={b.label}><strong>{b.bank}:</strong> {b.label}. <small>{b.terms}</small></li>)}</ul>
          )}
        </section>
      </div>

      <aside className="co-side" aria-label="Order summary">
        <h2>Order summary</h2>
        <ul className="co-items">
          {groupIds(items.map((p) => p.id)).map(({ id, qty }) => {
            const p = items.find((x) => x.id === id)!;
            return (
              <li key={id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl(p, p.images[0] ?? "")} alt="" width={56} height={Math.round(56 * p.aspect)} />
                <span>{p.brand} {p.title}<small>Size {sizeLabel(p.size, p)}{qty > 1 ? `. Quantity ${qty}` : ""}{bag.wantsFix(p.id) && fixFor(p) ? <>. Fix +{inr(fixFor(p)!.price)}{qty > 1 ? " each" : ""} <button type="button" className="link-btn" onClick={() => bag.setFix(p.id, false)} aria-label={`Remove the fix for ${p.brand} ${p.title}`}>Remove fix</button></> : ""}</small></span>
                <strong>{inr(priceOf(p) * qty)}</strong>
              </li>
            );
          })}
        </ul>
        <PriceSummary q={q} />
        {anyFix && <p className="muted small">We send you a photo of each fixed piece before it ships.</p>}
        {error && <p className="form-err" role="alert" tabIndex={-1} ref={errRef}>{error}</p>}
        {previewDone && (
          <p className="preview-note" role="status">
            <strong>This is a preview, so payments are off.</strong> No order was placed and nothing was sent.
            On the live site this button opens Razorpay to pay by UPI, card or netbanking.
          </p>
        )}
        {demoOrder ? (
          <div className="demo-pay">
            <p><strong>Test payment.</strong> No money moves. This only exists in test mode.</p>
            <button type="button" className="btn btn-dark btn-wide" onClick={payDemo} disabled={busy}>Pay {inr(q.total)} (test)</button>
          </div>
        ) : (
          <button type="submit" className="btn btn-dark btn-wide" disabled={busy || !methods || (!methods.prepaid && !methods.cod)}>
            {busy ? "Please wait…" : payment === "cod" ? `Place order, pay ${inr(q.total)} on delivery` : `Pay ${inr(q.total)}`}
          </button>
        )}
        <p className="g-line">Every piece is covered by the <Link href="/guarantee">Snagzo Guarantee</Link>: original brand, exactly as shown, {site.guarantee.stitchDays}-day stitch guarantee.</p>
        <p className="muted small">By placing the order you agree to the <Link href="/policies/terms">terms</Link> and <Link href="/policies/returns">returns policy</Link>.{holdsPieces ? " One-of-a-kind pieces are held for you for 15 minutes while you pay." : ""}</p>
      </aside>
    </form>
  );
}

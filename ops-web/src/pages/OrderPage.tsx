import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { ACTION_LABEL, STATUS_LABEL, dateTime, problemMessage, rupees } from "../lib/format";
import { useOrderActionMutation, useOrderQuery } from "../services/api";
import type { FulfilmentAction, OrderDetail } from "../services/types";
import { ErrorNote, Loading, PageTitle, StatusBadge } from "../components/ui";

const COURIERS = ["Shadowfax", "Delhivery", "Porter", "Blue Dart", "India Post", "Ekart"];

function ShipForm({ onShip, busy }: { onShip: (courier: string, tracking: string) => void; busy: boolean }) {
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const valid = courier.trim().length >= 2 && /^[A-Za-z0-9-]{4,40}$/.test(tracking.trim());

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) onShip(courier.trim(), tracking.trim());
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label>
        <span className="mb-1 block text-sm font-semibold">Courier</span>
        <input className="field" list="couriers" value={courier} onChange={(e) => setCourier(e.target.value)} maxLength={40} required />
        <datalist id="couriers">{COURIERS.map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <label>
        <span className="mb-1 block text-sm font-semibold">Tracking number</span>
        <input className="field font-mono" value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={40} required
          pattern="[A-Za-z0-9-]{4,40}" title="Letters, digits and dashes, 4 to 40 characters" />
      </label>
      <button type="submit" className="btn btn-primary" disabled={!valid || busy}>Mark shipped</button>
    </form>
  );
}

function Actions({ order }: { order: OrderDetail }) {
  const [act, { isLoading, error, reset }] = useOrderActionMutation();
  const run = (action: FulfilmentAction, courier?: string, trackingNumber?: string) => {
    reset();
    void act({ id: order.id, action, courier, trackingNumber });
  };
  if (order.nextActions.length === 0) return <p className="text-muted">Nothing to do on this order right now.</p>;
  return (
    <div className="space-y-3">
      {order.nextActions.map((a) =>
        a === "SHIP" ? (
          <ShipForm key={a} busy={isLoading} onShip={(c, t) => run("SHIP", c, t)} />
        ) : (
          <button key={a} type="button" className="btn btn-primary" disabled={isLoading} onClick={() => run(a)}>
            {ACTION_LABEL[a]}
          </button>
        ),
      )}
      <ErrorNote message={problemMessage(error)} />
    </div>
  );
}

export function OrderPage() {
  const { id = "" } = useParams();
  const { data: order, isLoading, error } = useOrderQuery(id, { skip: !/^[A-Za-z0-9]{1,32}$/.test(id) });

  if (isLoading) return <Loading />;
  if (!order) return <><ErrorNote message={problemMessage(error) || "No such order."} /><Link to="/orders" className="mt-4 inline-block underline">Back to orders</Link></>;

  const c = order.contact;
  return (
    <>
      <Link to="/orders" className="text-sm underline underline-offset-4">Back to orders</Link>
      <PageTitle aside={<StatusBadge status={order.status} />}>
        <span className="font-mono text-2xl sm:text-3xl">{order.id}</span>
      </PageTitle>

      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-8">
          <section aria-labelledby="todo">
            <h2 id="todo" className="mb-3 text-xl">Next step</h2>
            <Actions order={order} />
          </section>

          <section aria-labelledby="pieces">
            <h2 id="pieces" className="mb-3 text-xl">In the parcel</h2>
            <ul className="divide-y divide-dashed divide-ink/25 rounded-lg border border-ink/15 bg-white">
              {order.items.map((it) => (
                <li key={it.id} className="flex justify-between gap-4 px-4 py-3">
                  <span>
                    <span className="font-semibold">{it.brand}</span> {it.title}, size {it.size}
                    <span className="block font-mono text-xs text-muted">{it.id}</span>
                    {it.fixJobs.length > 0 ? <span className="mt-1 block text-sm">Fix before shipping: {it.fixJobs.join(", ")}</span> : null}
                  </span>
                  <span className="tabular">{rupees(it.price)}</span>
                </li>
              ))}
            </ul>
            <p className="tabular mt-2 text-right font-semibold">
              {order.payment === "cod" ? `Collect ${rupees(order.total)} in cash` : `Paid ${rupees(order.total)} online`}
            </p>
          </section>

          <section aria-labelledby="history">
            <h2 id="history" className="mb-1 text-xl">History</h2>
            <p className={`mb-3 text-sm ${order.history.intact ? "text-muted" : "font-semibold text-flaw"}`}>
              {order.history.intact
                ? "Every step checks out against the tamper-evident log."
                : `The log does not check out from step ${order.history.brokenAt}: ${order.history.verdict}`}
            </p>
            <ol className="border-l border-dashed border-ink/40 pl-4">
              {order.history.steps.map((s) => (
                <li key={s.seq} className="mb-3">
                  <p className="font-semibold">{STATUS_LABEL[s.status] ?? s.status}</p>
                  <p className="text-sm text-muted">{dateTime(s.at)}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="customer" className="rounded-lg border border-ink/15 bg-white p-4">
            <h2 id="customer" className="mb-2 text-xl">Deliver to</h2>
            {c.readable ? (
              <address className="not-italic">
                <p className="font-semibold">{c.name}</p>
                <p>{c.line1}</p>
                {c.line2 ? <p>{c.line2}</p> : null}
                <p>{c.city}, {c.state} {c.pincode}</p>
                <p className="mt-2"><a className="underline underline-offset-4" href={`tel:+91${c.phone}`}>+91 {c.phone}</a></p>
              </address>
            ) : (
              <p className="text-muted">Customer details are encrypted and this server has no key to open them.</p>
            )}
          </section>
          {order.shipment?.courier ? (
            <section aria-labelledby="parcel" className="rounded-lg border border-ink/15 bg-white p-4">
              <h2 id="parcel" className="mb-2 text-xl">Parcel</h2>
              <p>{order.shipment.courier}</p>
              <p className="font-mono">{order.shipment.trackingNumber}</p>
              {order.shipment.packedBy ? <p className="mt-2 text-sm text-muted">Packed by {order.shipment.packedBy}</p> : null}
            </section>
          ) : null}
          <p className="text-sm text-muted">Placed {dateTime(order.createdAt)}</p>
        </aside>
      </div>
    </>
  );
}

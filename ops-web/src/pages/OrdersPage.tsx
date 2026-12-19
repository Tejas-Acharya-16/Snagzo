import { Link, useSearchParams } from "react-router";
import { dateTime, problemMessage, rupees } from "../lib/format";
import { useOrdersQuery } from "../services/api";
import { Empty, ErrorNote, Loading, PageTitle, StatusBadge } from "../components/ui";

export const TABS = [
  { key: "pack", label: "To pack", statuses: "paid,cod_placed", empty: "Nothing to pack. New paid and cash-on-delivery orders show up here." },
  { key: "ship", label: "To ship", statuses: "packed", empty: "Nothing packed and waiting for a courier." },
  { key: "transit", label: "On the way", statuses: "shipped", empty: "No parcels on the way." },
  { key: "refunds", label: "Refunds due", statuses: "needs_refund", empty: "No refunds due." },
  { key: "done", label: "Done", statuses: "delivered,refunded", empty: "No finished orders yet." },
] as const;

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  // The address bar is untrusted: anything that is not a known tab falls back to the first one.
  const tab = TABS.find((t) => t.key === params.get("tab")) ?? TABS[0];
  const { data, isFetching, isLoading, error } = useOrdersQuery({ statuses: tab.statuses }, { pollingInterval: 30_000 });

  return (
    <>
      <PageTitle aside={isFetching && !isLoading ? <span className="text-sm text-muted">Updating…</span> : null}>Orders</PageTitle>
      <div role="tablist" aria-label="Order stage" className="mb-5 flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={t.key === tab.key}
            onClick={() => setParams({ tab: t.key })}
            className={`min-h-11 rounded-md px-3 whitespace-nowrap ${t.key === tab.key ? "bg-ink font-semibold text-lime" : "text-ink hover:bg-stone"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={tab.label}>
        {isLoading ? <Loading /> : null}
        {error ? <ErrorNote message={problemMessage(error)} /> : null}
        {data && data.items.length === 0 ? <Empty title={tab.empty} /> : null}
        {data && data.items.length > 0 ? (
          <ol className="divide-y divide-dashed divide-ink/25 rounded-lg border border-ink/15 bg-white">
            {data.items.map((o) => (
              <li key={o.id}>
                <Link to={`/orders/${o.id}`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-3 hover:bg-paper sm:grid-cols-[9rem_1fr_auto_auto] sm:items-center">
                  <span className="font-mono text-sm font-semibold">{o.id}</span>
                  <span className="justify-self-end sm:order-last"><StatusBadge status={o.status} /></span>
                  <span className="text-sm">
                    {o.customer}, {o.city || "city not given"}
                    <span className="block text-muted">{dateTime(o.createdAt)}</span>
                  </span>
                  <span className="tabular justify-self-end text-sm sm:text-right">
                    {o.pieces} {o.pieces === 1 ? "piece" : "pieces"}, {rupees(o.total)}
                    <span className="block text-muted">{o.payment === "cod" ? "Collect cash" : "Prepaid"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : null}
        {data && data.total > data.items.length ? (
          <p className="mt-3 text-sm text-muted">Showing the oldest {data.items.length} of {data.total}. Clear these first.</p>
        ) : null}
      </div>
    </>
  );
}

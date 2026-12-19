import { STATUS_LABEL, dateTime, problemMessage } from "../lib/format";
import { useMarkRewardSentMutation, usePendingReferralsQuery } from "../services/api";
import { Empty, ErrorNote, Loading, PageTitle } from "../components/ui";

export function ReferralsPage() {
  const { data, isLoading, error } = usePendingReferralsQuery();
  const [markSent, sent] = useMarkRewardSentMutation();

  return (
    <>
      <PageTitle>Referral rewards</PageTitle>
      <p className="mb-6 max-w-prose text-muted">
        When a friend&apos;s order is delivered, send the person who shared the code their ₹100 coupon, then mark it sent.
      </p>
      {isLoading ? <Loading /> : null}
      <ErrorNote message={problemMessage(error ?? sent.error)} />
      {data && data.length === 0 ? <Empty title="No rewards waiting." /> : null}
      {data && data.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-ink/15 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr className="border-b border-dashed border-ink/25">
                <th className="px-4 py-2 font-normal">Code</th>
                <th className="px-4 py-2 font-normal">Send to</th>
                <th className="px-4 py-2 font-normal">Friend&apos;s order</th>
                <th className="px-4 py-2 font-normal"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.orderId} className="border-b border-dashed border-ink/15 last:border-0">
                  <td className="px-4 py-3 font-mono font-semibold">{r.code}</td>
                  <td className="px-4 py-3">{r.referrerPhone ? `+91 ${r.referrerPhone}` : "unknown"}</td>
                  <td className="px-4 py-3">
                    <span className="font-mono">{r.orderId}</span>
                    <span className="block text-muted">{STATUS_LABEL[r.friendOrderStatus]}, used {dateTime(r.usedAt)}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.rewardDue ? (
                      <button type="button" className="btn btn-primary" disabled={sent.isLoading} onClick={() => markSent(r.orderId)}>Mark reward sent</button>
                    ) : (
                      <span className="text-muted">Due after delivery</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}

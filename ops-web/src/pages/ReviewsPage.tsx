import { useState } from "react";
import { dateTime, problemMessage } from "../lib/format";
import { useDecideReviewMutation, useLazyReviewCheckQuery, useReviewsQuery } from "../services/api";
import type { Review, ReviewStatus } from "../services/types";
import { Empty, ErrorNote, Loading, PageTitle } from "../components/ui";

const VIEWS: { key: ReviewStatus; label: string }[] = [
  { key: "pending", label: "To check" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

function ReviewCard({ review }: { review: Review }) {
  const [decide, { isLoading, error }] = useDecideReviewMutation();
  const [check, checked] = useLazyReviewCheckQuery();
  const ai = checked.data;

  return (
    <li className="rounded-lg border border-ink/15 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">{review.name} <span className="font-normal text-muted">on {review.piece}</span></p>
        <p className="tabular text-sm" aria-label={`Rated ${review.rating} out of 5`}>{review.rating} of 5</p>
      </div>
      <blockquote className="mt-2 border-l-2 border-dashed border-ink/40 pl-3">{review.text}</blockquote>
      <p className="mt-2 text-xs text-muted">Order {review.orderId}, {dateTime(review.createdAt)}</p>

      {review.flags.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Rule checks">
          {review.flags.map((f) => <li key={f} className="rounded border border-ink px-2 py-0.5 text-xs font-semibold">{f}</li>)}
        </ul>
      ) : null}

      {ai ? (
        <div className="mt-3 rounded-md bg-stone px-3 py-2 text-sm">
          {ai.aiAvailable ? (
            <>
              <p className="font-semibold">AI second opinion: {ai.aiLooksGenuine ? "reads like a real buyer" : "may not be genuine"}</p>
              {ai.aiConcerns.length > 0 ? <p>{ai.aiConcerns.join(". ")}</p> : null}
              <p className="text-muted">You decide. The AI never approves or rejects.</p>
            </>
          ) : (
            <p>AI is off, so only the rule checks above apply.</p>
          )}
        </div>
      ) : null}

      {review.status === "pending" ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={isLoading} onClick={() => decide({ id: review.id, approve: true })}>Approve</button>
          <button type="button" className="btn btn-danger" disabled={isLoading} onClick={() => decide({ id: review.id, approve: false })}>Reject</button>
          <button type="button" className="btn btn-quiet" disabled={checked.isFetching} onClick={() => check(review.id)}>
            {checked.isFetching ? "Checking…" : "Ask AI for a second opinion"}
          </button>
        </div>
      ) : null}
      <div className="mt-2"><ErrorNote message={problemMessage(error ?? checked.error)} /></div>
    </li>
  );
}

export function ReviewsPage() {
  const [view, setView] = useState<ReviewStatus>("pending");
  const { data, isLoading, error } = useReviewsQuery(view);

  return (
    <>
      <PageTitle>Reviews</PageTitle>
      <p className="mb-4 max-w-prose text-muted">
        Buyers write these after delivery. Approved reviews reach the site with the next deploy. Snagzo never edits a buyer&apos;s words.
      </p>
      <div className="mb-5 flex gap-1" role="group" aria-label="Show reviews">
        {VIEWS.map((v) => (
          <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => setView(v.key)}
            className={`min-h-11 rounded-md px-3 ${view === v.key ? "bg-ink font-semibold text-lime" : "hover:bg-stone"}`}>
            {v.label}
          </button>
        ))}
      </div>
      {isLoading ? <Loading /> : null}
      <ErrorNote message={problemMessage(error)} />
      {data && data.length === 0 ? <Empty title={view === "pending" ? "No reviews waiting." : `No ${view} reviews.`} /> : null}
      {data && data.length > 0 ? <ul className="space-y-4">{data.map((r) => <ReviewCard key={r.id} review={r} />)}</ul> : null}
    </>
  );
}

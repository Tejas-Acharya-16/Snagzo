import type { ReactNode } from "react";
import type { OrderStatus } from "../services/types";
import { STATUS_LABEL } from "../lib/format";

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-dashed border-ink/40 pb-4">
      <h1 className="text-3xl sm:text-4xl">{children}</h1>
      {aside}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-ink bg-white px-3 py-2 text-sm">
      {message}
    </p>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="stitch rounded-lg px-5 py-8 text-center text-ink/80">
      <p className="font-semibold text-ink">{title}</p>
      {children ? <div className="mt-1 text-sm">{children}</div> : null}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <p className="py-8 text-muted" aria-live="polite">
      {label}…
    </p>
  );
}

const STATUS_STYLE: Partial<Record<OrderStatus, string>> = {
  paid: "bg-lime text-ink",
  cod_placed: "bg-lime text-ink",
  packed: "bg-stone text-ink",
  shipped: "bg-ink text-paper",
  delivered: "border border-ink/30 text-ink",
  needs_refund: "border border-flaw text-flaw",
  refunded: "border border-ink/30 text-muted",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLE[status] ?? "bg-stone text-ink"}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

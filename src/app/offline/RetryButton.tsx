"use client";

/** Reloads the page the shopper wanted; the service worker sends it to the network first. */
export function RetryButton() {
  return (
    <button type="button" className="btn" onClick={() => window.location.reload()}>
      Try again
    </button>
  );
}

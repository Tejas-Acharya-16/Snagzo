import { describe, expect, it } from "vitest";
import { problemMessage, rupees, shortDay } from "./format";

describe("format", () => {
  it("writes rupees the Indian way", () => {
    expect(rupees(129999)).toBe("₹1,29,999");
  });

  it("names a calendar day in India time", () => {
    expect(shortDay("2026-12-20")).toBe("20 Dec");
  });

  it("prefers the server's own words for errors", () => {
    expect(problemMessage({ status: 409, data: { detail: "This order changed while you were looking at it." } })).toBe(
      "This order changed while you were looking at it.",
    );
    expect(problemMessage({ status: 400, data: { detail: "x", fields: { trackingNumber: "Letters, digits and dashes only" } } })).toBe(
      "trackingNumber: Letters, digits and dashes only",
    );
    expect(problemMessage({ status: "FETCH_ERROR", error: "TypeError" })).toMatch(/Could not reach the server/);
    expect(problemMessage(undefined)).toBe("");
  });
});

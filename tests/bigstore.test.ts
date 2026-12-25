import { describe, expect, it } from "vitest";
import { deliveryBy, etaFor, indiaDay } from "@/lib/delivery";
import { canAskCancel, helpMail, orderStep, parseOrders, withOrder } from "@/lib/myOrders";

// 25 Dec 2026, 10:00 in India (04:30 UTC), and 22:30 in India (17:00 UTC)
const MORNING = new Date("2026-12-25T04:30:00Z");
const NIGHT = new Date("2026-12-25T17:00:00Z");

describe("delivery date", () => {
  it("names the India date, whatever the device time zone", () => {
    expect(indiaDay(MORNING, 0)).toBe("Fri, 25 Dec");
    // 23:00 UTC on 25 Dec is already 26 Dec in India
    expect(indiaDay(new Date("2026-12-25T23:00:00Z"), 0)).toBe("Sat, 26 Dec");
    expect(indiaDay(MORNING, 7)).toBe("Fri, 1 Jan");
  });
  it("Bengaluru: today before the last express hour, tomorrow after it", () => {
    expect(deliveryBy("560034", MORNING)).toBe("Get it today");
    expect(deliveryBy("560034", NIGHT)).toBe("Get it tomorrow, Sat, 26 Dec");
  });
  it("rest of Karnataka: by the last day of the stated range", () => {
    expect(deliveryBy("575001", MORNING)).toBe("Get it by Mon, 28 Dec");
  });
  it("no date where we do not deliver, or for a half-typed pincode", () => {
    expect(deliveryBy("110001", MORNING)).toBeNull();
    expect(deliveryBy("5600", MORNING)).toBeNull();
    expect(etaFor("110001", false, MORNING)?.by).toBeNull();
    expect(etaFor("575001", false, MORNING)?.by).toBe("Get it by Mon, 28 Dec");
  });
});

describe("orders on this device", () => {
  it("drops anything that is not a real order number", () => {
    const raw = JSON.stringify([{ id: "SZ12345678", at: "2026-12-25T10:00:00Z" }, { id: "<script>", at: "x" }, "SZ1", null, { id: "sz12345678", at: "" }, { id: "SZ87654321", at: "nope" }]);
    expect(parseOrders(raw)).toEqual([{ id: "SZ12345678", at: "2026-12-25T10:00:00Z" }, { id: "SZ87654321", at: "" }]);
    expect(parseOrders("not json")).toEqual([]);
    expect(parseOrders('{"id":"SZ12345678"}')).toEqual([]);
  });
  it("puts the newest first without repeats and keeps at most 20", () => {
    let list = [] as ReturnType<typeof parseOrders>;
    for (let n = 0; n < 25; n++) list = withOrder(list, { id: `SZ${String(10000000 + n)}`, at: "" });
    expect(list).toHaveLength(20);
    expect(list[0]!.id).toBe("SZ10000024");
    list = withOrder(list, { id: "sz10000010", at: "" });
    expect(list[0]!.id).toBe("SZ10000010");
    expect(list.filter((o) => o.id === "SZ10000010")).toHaveLength(1);
  });
});

describe("order steps and help", () => {
  it("maps statuses to the four steps", () => {
    expect(orderStep("paid")).toBe(0);
    expect(orderStep("cod_placed")).toBe(0);
    expect(orderStep("packed")).toBe(1);
    expect(orderStep("shipped")).toBe(2);
    expect(orderStep("delivered")).toBe(3);
    expect(orderStep("failed")).toBeNull();
    expect(orderStep("pending_payment")).toBeNull();
  });
  it("offers to cancel only before the order leaves", () => {
    expect(canAskCancel("paid")).toBe(true);
    expect(canAskCancel("packed")).toBe(true);
    expect(canAskCancel("shipped")).toBe(false);
    expect(canAskCancel("delivered")).toBe(false);
  });
  it("fills the order number into the email", () => {
    const m = helpMail("a@b.co", "cancel", "SZ12345678");
    expect(m.startsWith("mailto:a@b.co?subject=Cancel%20order%20SZ12345678&body=")).toBe(true);
    expect(decodeURIComponent(m.split("body=")[1]!)).toContain("Please cancel my order SZ12345678.");
  });
});

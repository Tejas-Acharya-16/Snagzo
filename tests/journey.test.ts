import { describe, expect, it } from "vitest";
import { MemoryAdminData, indiaDay } from "@/lib/server/admin/data";
import { FUNNEL_STEPS, isFunnelStep } from "@/lib/funnel";
import { dropLine, nextDrop } from "@/lib/drops";

// times below are India time (UTC+5:30)
const ist = (s: string) => new Date(`${s}+05:30`).getTime();

describe("weekly drop line", () => {
  it("never shows a day before the first drop", () => {
    expect(nextDrop(ist("2026-12-26T10:00:00"))).toBe("2027-01-01");
    expect(dropLine(ist("2026-12-26T10:00:00"))).toBe("Next drop: Friday 1 Jan");
  });
  it("says today on a drop day, in India time", () => {
    expect(dropLine(ist("2027-01-01T00:30:00"))).toBe("New drop today");
    expect(dropLine(ist("2027-01-08T23:00:00"))).toBe("New drop today");
  });
  it("moves to the next Friday after a drop day", () => {
    expect(nextDrop(ist("2027-01-02T09:00:00"))).toBe("2027-01-08");
    expect(dropLine(ist("2027-01-07T22:00:00"))).toBe("Next drop: Friday 8 Jan");
  });
});

describe("drop-off funnel (same rules as 009_funnel.sql)", () => {
  it("knows only the listed steps", () => {
    for (const s of FUNNEL_STEPS) expect(isFunnelStep(s)).toBe(true);
    expect(isFunnelStep("buy_now_please")).toBe(false);
    expect(isFunnelStep(42)).toBe(false);
  });

  it("counts each person once a day per step, and orders as orders", async () => {
    const d = new MemoryAdminData();
    const now = new Date().toISOString();
    d.ordersFor = () => [
      { id: "S1", createdAt: now, status: "paid", payment: "prepaid", total: 799, items: [{ id: "a-m" }] },
      { id: "S2", createdAt: now, status: "pending_payment", payment: "prepaid", total: 799, items: [{ id: "a-l" }] },
    ];
    const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64);
    await d.recordView({ path: "/", piece: null, fp: a, referrer: null, device: "phone" });
    await d.recordView({ path: "/", piece: null, fp: b, referrer: null, device: "phone" });
    await d.recordView({ path: "/", piece: null, fp: c, referrer: null, device: "phone" });
    await d.recordView({ path: "/p/a-m", piece: "a-m", fp: a, referrer: null, device: "phone" });
    await d.recordView({ path: "/p/a-m", piece: "a-m", fp: a, referrer: null, device: "phone" });
    await d.recordView({ path: "/p/a-m", piece: "a-m", fp: b, referrer: null, device: "phone" });
    await d.recordStep("bag_add", a);
    await d.recordStep("bag_add", a);
    await d.recordStep("bag_add", b);
    await d.recordView({ path: "/checkout", piece: null, fp: a, referrer: null, device: "phone" });
    await d.recordView({ path: "/checkout", piece: null, fp: b, referrer: null, device: "phone" });
    await d.recordStep("area_blocked", b);
    await d.recordStep("pay_click", a);
    await d.recordStep("pay_closed", a);
    const today = indiaDay();
    expect(await d.funnel(today, today)).toEqual({
      from: today, to: today,
      visitors: 3, viewed_piece: 2, added_to_bag: 2, opened_checkout: 2, pressed_pay: 1, placed: 1,
      closed_payment: 1, payment_failed: 0, outside_area: 1,
    });
  });
});

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { OWNER, PACKER, fakeServer, json, problem } from "../test/fakeServer";
import { renderApp, signedInAs } from "../test/render";

const order = {
  id: "SZ1A2B3C4D5E", createdAt: "2026-12-20T05:00:00Z", status: "packed", payment: "cod", total: 1299,
  items: [{ id: "lev-511-1", brand: "Levi's", title: "511 slim jeans", size: "32", price: 1299, fixJobs: [] }],
  contact: { name: "Asha Rao", phone: "9876543210", email: "", line1: "12, 4th Cross", line2: "", city: "Bengaluru", state: "Karnataka", pincode: "560041", readable: true },
  nextActions: ["SHIP"],
  history: { intact: true, verdict: "ok", brokenAt: 0, steps: [{ seq: 1, type: "order.created", status: "pending_payment", at: "2026-12-20T05:00:00Z", hash: "a" }] },
};

describe("pages", () => {
  it("restores the session from the cookie on load, then shows the page", async () => {
    fakeServer({
      "POST /api/auth/refresh": () => json({ accessToken: "t", expiresInSeconds: 900, user: PACKER }),
      "GET /api/orders": () => json({ items: [], page: 0, size: 50, total: 0 }),
    });
    renderApp("/orders");
    expect(await screen.findByText(/Nothing to pack/)).toBeInTheDocument();
    // packers do not see owner screens in the menu
    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
  });

  it("sends a signed-out visitor to sign in and shows the server's message on a wrong password", async () => {
    fakeServer({
      "POST /api/auth/refresh": () => problem(401, "Please sign in again."),
      "POST /api/auth/login": () => problem(401, "That email and password do not match."),
    });
    renderApp("/dashboard");
    await userEvent.type(await screen.findByLabelText("Email"), "owner@snagzo.test");
    await userEvent.type(screen.getByLabelText("Password"), "wrong one");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That email and password do not match.");
  });

  it("lists orders for the tab in the address bar and ignores an unknown tab", async () => {
    const { calls } = fakeServer({
      "GET /api/orders": () => json({ items: [{ id: "SZ1", createdAt: "2026-12-20T05:00:00Z", status: "paid", payment: "prepaid", total: 899, pieces: 1, customer: "Asha", city: "Bengaluru" }], page: 0, size: 50, total: 1 }),
    });
    renderApp("/orders?tab=<script>", signedInAs(OWNER));
    expect(await screen.findByText("SZ1")).toBeInTheDocument();
    expect(calls[0]?.path).toContain("status=paid%2Ccod_placed");
  });

  it("will not mark an order shipped without a valid tracking number", async () => {
    const { calls } = fakeServer({
      "GET /api/orders/SZ1A2B3C4D5E": () => json(order),
      "POST /api/orders/SZ1A2B3C4D5E/actions": () => json({ ...order, status: "shipped", nextActions: ["DELIVER"] }),
    });
    renderApp("/orders/SZ1A2B3C4D5E", signedInAs(PACKER));
    const ship = await screen.findByRole("button", { name: "Mark shipped" });
    expect(ship).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Courier"), "Shadowfax");
    await userEvent.type(screen.getByLabelText("Tracking number"), "SFX 1");
    expect(ship).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Tracking number"));
    await userEvent.type(screen.getByLabelText("Tracking number"), "SFX-12345");
    await userEvent.click(ship);
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(JSON.parse(calls.find((c) => c.method === "POST")!.body)).toEqual({ action: "SHIP", courier: "Shadowfax", trackingNumber: "SFX-12345" });
  });

  it("shows the conflict message when someone else changed the order first", async () => {
    fakeServer({
      "GET /api/orders/SZ1A2B3C4D5E": () => json({ ...order, status: "paid", nextActions: ["PACK"] }),
      "POST /api/orders/SZ1A2B3C4D5E/actions": () => problem(409, "This order changed while you were looking at it. Reload and try again."),
    });
    renderApp("/orders/SZ1A2B3C4D5E", signedInAs(PACKER));
    await userEvent.click(await screen.findByRole("button", { name: "Mark packed" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This order changed while you were looking at it.");
  });

  it("keeps packers out of owner pages", async () => {
    fakeServer({ "GET /api/orders": () => json({ items: [], page: 0, size: 50, total: 0 }) });
    renderApp("/users", signedInAs(PACKER));
    expect(await screen.findByRole("heading", { name: "Orders" })).toBeInTheDocument();
  });
});

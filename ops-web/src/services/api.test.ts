import { describe, expect, it } from "vitest";
import { makeStore } from "../app/store";
import { OWNER, fakeServer, json, problem } from "../test/fakeServer";
import { api } from "./api";

const page = { items: [], page: 0, size: 50, total: 0 };

describe("API client", () => {
  it("sends the access token and the app header on every request", async () => {
    const { calls } = fakeServer({ "GET /api/orders": () => json(page) });
    const store = makeStore({ auth: { status: "signedIn", accessToken: "token-1", user: OWNER } });
    await store.dispatch(api.endpoints.orders.initiate({ statuses: "paid" }));
    expect(calls[0]).toMatchObject({ path: "/api/orders?status=paid&page=0&size=50", auth: "Bearer token-1" });
  });

  it("refreshes an expired token once and retries the request", async () => {
    let first = true;
    const { calls } = fakeServer({
      "GET /api/orders": (req) => {
        if (req.headers.get("authorization") === "Bearer token-2") return json(page);
        first = false;
        return problem(401, "expired");
      },
      "POST /api/auth/refresh": () => json({ accessToken: "token-2", expiresInSeconds: 900, user: OWNER }),
    });
    const store = makeStore({ auth: { status: "signedIn", accessToken: "token-1", user: OWNER } });
    const result = await store.dispatch(api.endpoints.orders.initiate({ statuses: "paid" }));
    expect(first).toBe(false);
    expect(result.data).toEqual(page);
    expect(store.getState().auth.accessToken).toBe("token-2");
    expect(calls.map((c) => c.path.split("?")[0])).toEqual(["/api/orders", "/api/auth/refresh", "/api/orders"]);
  });

  it("uses one refresh for many requests that expire together, so the server never sees a reused token", async () => {
    const { calls } = fakeServer({
      "GET /api/orders": (req) => (req.headers.get("authorization") === "Bearer token-2" ? json(page) : problem(401, "expired")),
      "GET /api/dashboard": (req) => (req.headers.get("authorization") === "Bearer token-2" ? json({}) : problem(401, "expired")),
      "POST /api/auth/refresh": async () => {
        await new Promise((r) => setTimeout(r, 20));
        return json({ accessToken: "token-2", expiresInSeconds: 900, user: OWNER });
      },
    });
    const store = makeStore({ auth: { status: "signedIn", accessToken: "token-1", user: OWNER } });
    await Promise.all([
      store.dispatch(api.endpoints.orders.initiate({ statuses: "paid" })),
      store.dispatch(api.endpoints.dashboard.initiate()),
    ]);
    expect(calls.filter((c) => c.path === "/api/auth/refresh")).toHaveLength(1);
  });

  it("signs out when the refresh is refused", async () => {
    fakeServer({
      "GET /api/orders": () => problem(401, "expired"),
      "POST /api/auth/refresh": () => problem(401, "Please sign in again."),
    });
    const store = makeStore({ auth: { status: "signedIn", accessToken: "token-1", user: OWNER } });
    await store.dispatch(api.endpoints.orders.initiate({ statuses: "paid" }));
    expect(store.getState().auth).toEqual({ status: "signedOut", accessToken: null, user: null });
  });
});

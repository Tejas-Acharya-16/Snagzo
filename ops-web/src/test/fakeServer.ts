import { vi } from "vitest";

type Handler = (req: Request) => Response | Promise<Response>;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const problem = (status: number, detail: string) =>
  new Response(JSON.stringify({ status, detail }), { status, headers: { "content-type": "application/problem+json" } });

/** Replaces fetch with a table of "METHOD /path" handlers and records every request it sees. */
export function fakeServer(routes: Record<string, Handler>) {
  const calls: { method: string; path: string; auth: string | null; body: string }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const url = new URL(req.url);
    const key = `${req.method} ${url.pathname}`;
    calls.push({ method: req.method, path: url.pathname + url.search, auth: req.headers.get("authorization"), body: await req.clone().text() });
    const handler = routes[key];
    return handler ? handler(req) : problem(404, `no fake for ${key}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

export const OWNER = { id: "u1", email: "owner@snagzo.test", name: "Tejas", role: "OWNER" as const };
export const PACKER = { id: "u2", email: "ravi@snagzo.test", name: "Ravi", role: "PACKER" as const };

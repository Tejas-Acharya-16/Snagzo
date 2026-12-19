// Load test against a local production build (test mode: in-memory store, demo payments).
//   npm run build:test && NEXT_DIST_DIR=.next-test NEXT_PUBLIC_SNAGZO_TEST=1 npx next start -p 3312 &
//   npm run load-test            (BASE=http://localhost:3312 by default)
// It measures our code on one machine, not Cloudflare's network: on Workers, pages come from the edge cache
// and each API call runs in its own instance near the buyer.
import autocannon from "autocannon";

const BASE = process.env.BASE ?? "http://localhost:3312";
const quoteBody = JSON.stringify({ ids: ["smp-overshirt-olive", "smp-shirt-sky"], code: "", payment: "prepaid" });
const runs = [
  { name: "Home page (HTML)", url: "/", connections: 50, duration: 10 },
  { name: "Product page (HTML)", url: "/p/smp-overshirt-olive", connections: 50, duration: 10 },
  { name: "Health check (API)", url: "/api/health", connections: 50, duration: 10 },
  { name: "Stock list (API)", url: "/api/stock", connections: 50, duration: 10 },
  { name: "Price quote (API, under the rate limit)", url: "/api/quote", method: "POST", body: quoteBody, connections: 4, duration: 10, overallRate: 40 },
  { name: "Price quote flood (API, limiter answering)", url: "/api/quote", method: "POST", body: quoteBody, connections: 50, duration: 10 },
];

const rows = [];
for (const r of runs) {
  const res = await autocannon({
    url: BASE + r.url, method: r.method ?? "GET", body: r.body, connections: r.connections, duration: r.duration,
    overallRate: r.overallRate, headers: { "content-type": "application/json", origin: BASE },
  });
  const codes = Object.entries(res.statusCodeStats ?? {}).map(([c, v]) => `${c}: ${v.count}`).join(", ");
  rows.push(`| ${r.name} | ${r.connections} | ${Math.round(res.requests.average)} | ${res.latency.p50} | ${res.latency.p99} | ${res.errors} | ${codes} |`);
  console.error(`done: ${r.name}`);
}
console.log("| Test | Connections | Requests/s | p50 ms | p99 ms | Errors | Status codes |");
console.log("|---|---|---|---|---|---|---|");
console.log(rows.join("\n"));

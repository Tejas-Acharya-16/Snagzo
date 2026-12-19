// The Cloudflare Worker entry (wrangler.jsonc "main"). Web requests go to the Next.js app that OpenNext builds;
// this file adds the two background jobs: the every-minute cron (publish order events, housekeeping) and the
// consumer of the order-events queue. See docs/SYSTEM_DESIGN.md.
// @ts-ignore: .open-next/worker.js is created by `opennextjs-cloudflare build`
import { default as nextHandler } from "../.open-next/worker.js";
import { runConsumer, runCron, type JobEnv } from "../src/lib/events/jobs";
import type { MessageLike } from "../src/lib/events/pipeline";

type Ctx = { waitUntil(p: Promise<unknown>): void };

export default {
  fetch: (nextHandler as { fetch: (req: Request, env: unknown, ctx: Ctx) => Promise<Response> }).fetch,

  async scheduled(_controller: unknown, env: JobEnv, ctx: Ctx) {
    ctx.waitUntil(
      runCron(env).catch((err: unknown) => {
        console.error(JSON.stringify({ level: "error", msg: "cron failed", error: err instanceof Error ? err.message : "unknown" }));
      }),
    );
  },

  async queue(batch: { queue: string; messages: readonly MessageLike[] }, env: JobEnv) {
    const r = await runConsumer(batch.messages, env);
    console.log(JSON.stringify({ level: "info", msg: "events: consumed", queue: batch.queue, ...r }));
  },
};

import "server-only";
import { publishOnce, type QueueLike } from "@/lib/events/pipeline";
import { SupabaseEvents } from "@/lib/events/source";
import { cloudflareContext, logLine } from "./http";
import { supabaseUrl } from "@/lib/supabaseKey";

/**
 * After an order changes, publish its event now instead of waiting for the next minute's cron.
 * Runs after the response is sent (waitUntil), so the buyer never waits for it. If anything is missing
 * (local dev, no queue) it does nothing: the cron still publishes within a minute.
 */
export function kickPublisher(): void {
  const cf = cloudflareContext();
  const queue = cf?.env?.ORDER_EVENTS as QueueLike | undefined;
  const url = supabaseUrl(process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!cf?.ctx || !queue || typeof queue.sendBatch !== "function" || !url || !key) return;
  cf.ctx.waitUntil(
    publishOnce(new SupabaseEvents(url, key), queue).catch((err: unknown) => {
      logLine("warn", { msg: "events: early publish failed, the cron will retry", error: err instanceof Error ? err.message : "unknown" });
    }),
  );
}

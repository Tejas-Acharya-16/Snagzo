// The Worker's background jobs, kept here so tests can run them without Cloudflare.
import { drain, consume, type MessageLike, type QueueLike } from "./pipeline";
import { SupabaseEvents, type EventSource } from "./source";
import { makeNotifier, ownerAlerts } from "./handlers";
import { supabaseUrl } from "@/lib/supabaseKey";

export type JobEnv = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ORDER_EVENTS?: QueueLike;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
};

export function eventSource(env: JobEnv, fetchImpl: typeof fetch = fetch): EventSource | null {
  const url = supabaseUrl(env.SUPABASE_URL);
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? new SupabaseEvents(url, key, fetchImpl) : null;
}

/**
 * Every minute (wrangler.jsonc "triggers"): housekeeping, then publish any events still waiting.
 * The call also keeps a free Supabase project from being paused for inactivity.
 */
export async function runCron(env: JobEnv, src = eventSource(env)): Promise<{ published: number; housekeeping: unknown } | { skipped: string }> {
  if (!src) return { skipped: "Supabase is not set up" };
  const housekeeping = await src.housekeeping();
  const published = env.ORDER_EVENTS ? await drain(src, env.ORDER_EVENTS) : 0;
  if (published) console.log(JSON.stringify({ level: "info", msg: "events: published", published }));
  return { published, housekeeping };
}

export async function runConsumer(messages: readonly MessageLike[], env: JobEnv, src = eventSource(env), fetchImpl: typeof fetch = fetch) {
  if (!src) {
    for (const m of messages) m.retry({ delaySeconds: 300 });
    return { acked: 0, retried: messages.length, dropped: 0 };
  }
  return consume(messages, src, [ownerAlerts(makeNotifier(env, fetchImpl))]);
}

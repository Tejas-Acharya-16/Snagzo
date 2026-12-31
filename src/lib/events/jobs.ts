// The Worker's background jobs, kept here so tests can run them without Cloudflare.
import { drain, consume, type MessageLike, type QueueLike } from "./pipeline";
import { SupabaseEvents, type EventSource } from "./source";
import { makeNotifier, ownerAlerts } from "./handlers";
import { supabaseUrl } from "@/lib/supabaseKey";
import { makeSender, type WaEnv } from "@/lib/whatsapp/cloud";
import { buyerWhatsApp, cartReminders, type WaStore } from "@/lib/whatsapp/buyer";
import { SupabaseWa } from "@/lib/whatsapp/db";
import { piiKeys } from "@/lib/server/pii";

export type JobEnv = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ORDER_EVENTS?: QueueLike;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  PII_KEY?: string;
  PII_KEY_PREVIOUS?: string;
  PII_HASH_KEY?: string;
} & WaEnv;

/** The buyer's WhatsApp jobs: null (do nothing) unless the owner's switch, the Meta keys and the database are all set. */
export function waJobs(env: JobEnv, fetchImpl: typeof fetch = fetch): { send: NonNullable<ReturnType<typeof makeSender>>; db: WaStore } | null {
  const send = makeSender(env, fetchImpl);
  const url = supabaseUrl(env.SUPABASE_URL);
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!send || !url || !key) return null;
  return { send, db: new SupabaseWa(url, key, piiKeys(env as Record<string, string | undefined>), fetchImpl) };
}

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
  const wa = waJobs(env);
  const reminders = wa ? await cartReminders(wa.send, wa.db).catch(() => 0) : 0;
  if (reminders) console.log(JSON.stringify({ level: "info", msg: "whatsapp: cart reminders sent", reminders }));
  return { published, housekeeping };
}

export async function runConsumer(messages: readonly MessageLike[], env: JobEnv, src = eventSource(env), fetchImpl: typeof fetch = fetch) {
  if (!src) {
    for (const m of messages) m.retry({ delaySeconds: 300 });
    return { acked: 0, retried: messages.length, dropped: 0 };
  }
  const wa = waJobs(env, fetchImpl);
  return consume(messages, src, [ownerAlerts(makeNotifier(env, fetchImpl)), ...(wa ? [buyerWhatsApp(wa.send, wa.db)] : [])]);
}

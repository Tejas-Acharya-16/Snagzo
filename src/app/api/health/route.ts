import { site } from "@/config/site";
import { api, cloudflareContext, json } from "@/lib/server/http";
import { breakerStates } from "@/lib/server/resilience";
import { piiKeys } from "@/lib/server/pii";
import { supabaseUrl } from "@/lib/supabaseKey";

export const dynamic = "force-dynamic";

/**
 * For an uptime monitor (free ones ping every 5 minutes). It does not touch the database, so pinging it costs
 * nothing and cannot be used to load it. It shows which parts are wired up and whether a breaker is open.
 * No secrets, no keys, no counts.
 */
export const GET = api("health", async () => {
  const env = cloudflareContext()?.env;
  const store = supabaseUrl(process.env.SUPABASE_URL) && process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "not set up";
  let customerData: "encrypted" | "not encrypted" | "key error" = "not encrypted";
  try { customerData = piiKeys() ? "encrypted" : "not encrypted"; } catch { customerData = "key error"; }
  return json({
    ok: true,
    service: "snagzo",
    version: process.env.SNAGZO_VERSION ?? "dev",
    time: new Date().toISOString(),
    ordering: site.orderingOpen,
    parts: { store, queue: Boolean(env?.ORDER_EVENTS), customerData },
    breakers: breakerStates(),
  });
});

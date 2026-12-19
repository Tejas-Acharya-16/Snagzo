import "server-only";
import { buildSystemPrompt } from "./knowledge";
import { breakers, CircuitOpenError, UpstreamError, type CircuitBreaker } from "@/lib/server/resilience";

/**
 * One call to the Claude Messages API, from the server only.
 * - The key comes from the environment (a Cloudflare secret). It never reaches the browser or the repo.
 * - No tools are sent. The model can only return text; it cannot read an order or change anything.
 * - Any failure (no key, timeout, bad status, odd body) returns null, and the caller falls back to fixed answers.
 * - A circuit breaker: after 3 outages in a row the model is not called for a minute, so visitors get the
 *   fixed answers at once instead of waiting 12 seconds each for a timeout.
 */

export type LlmOptions = {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  breaker?: CircuitBreaker;
};

const API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-5-5";

export function aiConfigured(apiKey = process.env.ANTHROPIC_API_KEY): boolean {
  return Boolean(apiKey && apiKey.trim());
}

export async function askClaude(userMessage: string, opts: LlmOptions = {}): Promise<string | null> {
  const apiKey = (opts.apiKey ?? process.env.ANTHROPIC_API_KEY ?? "").trim();
  if (!apiKey) return null;
  const doFetch = opts.fetchImpl ?? fetch;
  const model = opts.model ?? process.env.SUPPORT_MODEL ?? DEFAULT_MODEL;

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 12_000);
  try {
    return await (opts.breaker ?? breakers.ai).run(async () => {
      const res = await doFetch(API_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model,
          max_tokens: 350,
          temperature: 0.2,
          system: buildSystemPrompt(),
          messages: [{ role: "user", content: userMessage }],
        }),
        signal: ctl.signal,
        cache: "no-store",
      });
      // Status only: the body can echo the request, which holds the customer's words.
      if (!res.ok) throw new UpstreamError("ai", res.status);
      const data = (await res.json()) as { content?: unknown };
      if (!Array.isArray(data.content)) return null;
      const text = data.content
        .map((b) => (b && typeof b === "object" && (b as { type?: unknown }).type === "text" && typeof (b as { text?: unknown }).text === "string" ? (b as { text: string }).text : ""))
        .join("")
        .trim();
      return text || null;
    });
  } catch (err) {
    if (err instanceof CircuitOpenError) return null; // already logged when it opened
    console.error(err instanceof UpstreamError ? `support: model call failed with status ${err.status}` : "support: model call failed (network or timeout)");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

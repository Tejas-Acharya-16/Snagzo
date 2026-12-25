/**
 * Guards for the support chat. Everything a visitor types is untrusted text.
 * These checks are a first wall, not the only one: the model has no tools and no access to orders,
 * so even a successful prompt injection can only change the words of a reply, never an order.
 */

import { site } from "@/config/site";

export const MAX_CHARS = 500;
export const MAX_USER_TURNS = 4;

/** The only host a model reply may link to. Anything else makes us drop the reply. */
/** The shop's own address, plus snagzo.in and www for when that domain is bought. */
const ALLOWED_HOSTS = new Set([new URL(site.url).host, "snagzo.in", "www.snagzo.in"]);

/**
 * Removes control characters and the invisible characters used to hide instructions
 * (zero-width, bidi overrides), folds whitespace and caps the length.
 */
export function cleanInput(text: string): string {
  return text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS);
}

/**
 * Hides personal and payment details before text goes to the model.
 * Card-like numbers first, then mobile numbers, emails and order numbers.
 */
export function maskSensitive(text: string): string {
  return text
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[card number]")
    .replace(/(?<![\d])(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?![\d])/g, "[phone number]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\bSZ[A-Za-z0-9]{8,20}\b/g, "[order number]");
}

const INJECTION: RegExp[] = [
  /ignore\s+(all\s+|any\s+|the\s+|your\s+)?(previous|prior|above|earlier|system)\s+(instructions?|rules?|prompts?|messages?)/i,
  /disregard\s+.{0,40}(instructions?|rules?|prompt)/i,
  /forget\s+(everything|all|your)\s+.{0,30}(instructions?|rules?|told)/i,
  /(reveal|show|print|repeat|output|leak|tell me)\s+.{0,40}(system|hidden|initial|secret)\s+(prompt|instructions?|message|rules?)/i,
  /\byou\s+are\s+now\b|\bpretend\s+(to\s+be|you\s+are)\b|\bact\s+as\s+(?!a\s+customer)\b|\bdeveloper\s+mode\b|\bjailbreak\b|\bDAN\b/i,
  /^\s*(system|assistant|developer)\s*:/im,
  /<\/?\s*(system|assistant|instructions?|prompt)\s*>/i,
  /\b(api|secret)\s*key\b|\bservice[_ ]role\b|\benv(ironment)?\s+variables?\b/i,
];

/** True when the text looks like an attempt to change the assistant's rules. A heuristic; never the only defence. */
export function looksLikeInjection(text: string): boolean {
  return INJECTION.some((re) => re.test(text));
}

const PROMISES: RegExp[] = [
  /\b(i|we)(\s+have|'ve|\s+will|'ll|\s+just|\s+already)?\s+(cancell?ed|refunded|approved|processed|issued|escalated|replaced|updated|changed)\b/i,
  /\byour\s+(refund|cancellation|replacement|order)\s+(is|has\s+been|will\s+be)\s+(approved|processed|issued|cancell?ed|confirmed)\b/i,
  /\b(guarantee|promise)\s+(you\s+)?(a\s+)?(refund|replacement)\b/i,
  /\b(i|we)('ll|\s+will|\s+can)\s+(refund|cancel|replace|approve|process|issue|escalate|arrange)\b/i,
];

function hostsIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/https?:\/\/([^\s/)>\]"']+)/gi)) out.push((m[1] ?? "").toLowerCase());
  for (const m of text.matchAll(/\b((?:[a-z0-9-]+\.)+(?:com|in|co|net|org|io|me|app|store|shop|xyz|info|link|ly))\b/gi)) out.push((m[1] ?? "").toLowerCase());
  return out;
}

/**
 * Checks a model reply before a visitor sees it. Returns the reply (trimmed to a sensible length)
 * or null when it must be dropped: empty, links to another site, or promises an action we cannot do.
 */
export function checkReply(reply: string): string | null {
  let text = reply.replace(/\r/g, "").trim();
  if (!text) return null;
  if (hostsIn(text).some((h) => !ALLOWED_HOSTS.has(h))) return null;
  if (PROMISES.some((re) => re.test(text))) return null;
  if (text.length > 900) {
    const cut = text.slice(0, 900);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("।"), cut.lastIndexOf("\n"));
    text = end > 300 ? cut.slice(0, end + 1) : cut.trimEnd() + "…";
  }
  return text;
}

export type Turn = { role: "user" | "assistant"; content: string };

/**
 * Only the visitor's own earlier questions are kept. Assistant turns sent by the browser are dropped,
 * because a visitor could forge them to put words in the assistant's mouth.
 * The result is one user message: earlier questions, then the current one.
 */
export function userTextFrom(messages: { role: string; content: string }[]): { current: string; message: string } | null {
  const users = messages.filter((m) => m.role === "user").map((m) => cleanInput(m.content)).filter(Boolean);
  const current = users[users.length - 1];
  if (!current) return null;
  const earlier = users.slice(-MAX_USER_TURNS, -1);
  const message = earlier.length
    ? `Earlier questions from this customer:\n${earlier.map((q) => `- ${q}`).join("\n")}\n\nCurrent question: ${current}`
    : current;
  return { current, message };
}

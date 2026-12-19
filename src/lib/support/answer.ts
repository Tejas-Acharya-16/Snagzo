import "server-only";
import { checkReply, cleanInput, looksLikeInjection, maskSensitive, userTextFrom } from "./guard";
import { DEFAULT_ANSWER, faqAnswer, matchIntent, type Answer, type Intent } from "./faq";
import { askClaude, type LlmOptions } from "./llm";

export type SupportReply = Answer & { source: "faq" | "ai" | "guard" };

const OFF_TOPIC: SupportReply = {
  reply: "I can only help with Snagzo: orders, shipping, returns, payments and the pieces we sell. Please use one of the buttons, or ask us directly.",
  handoff: false,
  source: "guard",
};

/** These need an exact action or a person, so a fixed answer is better than a model's words. */
const FIXED: Intent[] = ["track", "cancel", "human", "contact"];

const SAYS_PERSON = /talk to a person|speak to a person|write to us|whatsapp|contact us|reach us/i;

/**
 * Decides how to answer one visitor message.
 * Order: quick-reply intent, then guards, then fixed answers for actions, then the model, then fixed answers again.
 */
export async function answer(
  input: { messages: { role: string; content: string }[]; intent?: Intent },
  llm: LlmOptions = {},
): Promise<SupportReply> {
  if (input.intent) return { ...faqAnswer(input.intent), source: "faq" };

  const text = userTextFrom(input.messages);
  if (!text) return { ...DEFAULT_ANSWER, source: "guard" };
  if (looksLikeInjection(cleanInput(text.current))) return OFF_TOPIC;

  const intent = matchIntent(text.current);
  if (intent && FIXED.includes(intent)) return { ...faqAnswer(intent), source: "faq" };

  const raw = await askClaude(maskSensitive(text.message), llm);
  const checked = raw ? checkReply(raw) : null;
  if (checked) return { reply: checked, handoff: SAYS_PERSON.test(checked), source: "ai" };

  if (intent) return { ...faqAnswer(intent), source: "faq" };
  return { ...DEFAULT_ANSWER, source: "faq" };
}

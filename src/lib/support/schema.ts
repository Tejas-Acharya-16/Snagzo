import { z } from "zod";
import { MAX_CHARS } from "./guard";

/** What the help chat sends: the last few messages, and the chip the visitor tapped, if any. */
export const SupportBody = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(MAX_CHARS * 2) })).min(1).max(12),
  intent: z.enum(["track", "cancel", "returns", "shipping", "payments", "flaws", "sizing", "original", "offers", "reserve", "contact", "human"]).optional(),
});

import { api, json, overLimit, readBody, sameOrigin } from "@/lib/server/http";
import { answer } from "@/lib/support/answer";
import { SupportBody } from "@/lib/support/schema";

export const dynamic = "force-dynamic";


/** Support chat. No sign-in, no cookies, nothing stored. Each call answers one message. */
export const POST = api("support", async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "chat")) return json({ error: "Too many messages. Please wait a minute." }, 429);
  const body = await readBody(req, SupportBody);
  if (!body.ok) return body.res;
  const reply = await answer(body.data);
  return json(reply);
});

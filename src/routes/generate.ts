import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppBindings } from "../env";
import { BriefError, parseBrief } from "../generate/brief";
import { generateVerifiedScript, type PipelineEvent } from "../generate/pipeline";
import { createScript, failScript, finishScript } from "../db/scripts";
import { getQuota, QuotaExceededError, remainingTokens } from "../db/quotas";
import { requireAuth } from "./middleware";

export const generateRoutes = new Hono<AppBindings>();

generateRoutes.use("*", requireAuth);

/**
 * Streams generation as server-sent events: status → draft → verification per
 * round → done. The finished script is persisted before the stream closes.
 */
generateRoutes.post("/", async (c) => {
  const user = c.get("user");
  const requestId = c.get("requestId");

  let brief;
  try {
    brief = parseBrief(await c.req.json().catch(() => null));
  } catch (error) {
    if (error instanceof BriefError) return c.json({ error: error.message }, 400);
    throw error;
  }

  // Hard stop before any model call when the quota is spent.
  const quota = await getQuota(c.env, user.id);
  if (remainingTokens(quota) <= 0) {
    return c.json(
      {
        error: "You have used every token in this billing period. Upgrade to keep generating.",
        code: "quota_exceeded",
        remaining: 0,
        tier: quota.tier,
      },
      402
    );
  }

  const scriptId = await createScript(c.env, user.id, brief);

  return streamSSE(c, async (stream) => {
    const send = (event: PipelineEvent | { type: string; [key: string]: unknown }) =>
      stream.writeSSE({ event: event.type, data: JSON.stringify({ ...event, scriptId }) });

    await send({ type: "started", scriptId, brief });

    try {
      const result = await generateVerifiedScript(c.env, {
        userId: user.id,
        requestId,
        brief,
        onEvent: (event) => send(event),
      });

      await finishScript(c.env, scriptId, {
        title: brief.topic,
        content: result.content,
        verification: result.verification,
        rounds: result.rounds,
        tokenCost: result.tokenCost,
      });
      await send({ type: "saved", scriptId });
    } catch (error) {
      const quotaError = error instanceof QuotaExceededError;
      const message = (error as Error).message;
      await failScript(c.env, scriptId, message);
      await send({
        type: "error",
        message,
        code: quotaError ? "quota_exceeded" : "generation_failed",
      });
    }
  });
});

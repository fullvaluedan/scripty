import { Hono } from "hono";
import type { AppBindings } from "../env";
import { getStyleProfile, saveStyleProfile } from "../db/style";
import { buildStyleProfile, IngestError, parseJsonl } from "../style/ingest";
import { QuotaExceededError } from "../db/quotas";
import { requireAuth } from "./middleware";

export const styleRoutes = new Hono<AppBindings>();

styleRoutes.use("*", requireAuth);

styleRoutes.get("/profile", async (c) => {
  const profile = await getStyleProfile(c.env, c.get("user").id);
  if (!profile) return c.json({ profile: null });
  return c.json({
    profile: {
      voiceProfile: profile.voiceProfile,
      sourceCount: profile.sourceCount,
      updatedAt: profile.updatedAt,
      exemplars: profile.exemplars.map((e) => ({
        title: e.title,
        type: e.type,
        durationSeconds: e.durationSeconds,
        views: e.views,
        preview: e.script.slice(0, 240),
      })),
    },
  });
});

/**
 * Accepts the reference library as JSONL (raw text body or { jsonl: "..." }),
 * analyses it, and stores the resulting voice profile and exemplars.
 */
styleRoutes.post("/profile", async (c) => {
  const user = c.get("user");
  const contentType = c.req.header("content-type") ?? "";

  let jsonl: string;
  if (contentType.includes("application/json")) {
    const body = (await c.req.json().catch(() => null)) as { jsonl?: unknown } | null;
    jsonl = typeof body?.jsonl === "string" ? body.jsonl : "";
  } else {
    jsonl = await c.req.text();
  }

  try {
    const scripts = parseJsonl(jsonl);
    const result = await buildStyleProfile(c.env, {
      userId: user.id,
      requestId: c.get("requestId"),
      scripts,
    });
    await saveStyleProfile(
      c.env,
      user.id,
      result.voiceProfile,
      result.exemplars,
      result.sourceCount
    );
    return c.json({
      ok: true,
      sourceCount: result.sourceCount,
      exemplarCount: result.exemplars.length,
      voiceProfile: result.voiceProfile,
    });
  } catch (error) {
    if (error instanceof IngestError) return c.json({ error: error.message }, 400);
    if (error instanceof QuotaExceededError) {
      return c.json({ error: error.message, code: "quota_exceeded" }, 402);
    }
    return c.json({ error: (error as Error).message }, 500);
  }
});

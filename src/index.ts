import { Hono } from "hono";
import type { AppBindings, Env } from "./env";
import { handleAuthRequest } from "./auth";
import { handleWebhook } from "./billing/stripe";
import { accountRoutes } from "./routes/account";
import { billingRoutes } from "./routes/billing";
import { generateRoutes } from "./routes/generate";
import { scriptRoutes } from "./routes/scripts";
import { styleRoutes } from "./routes/style";
import { withRequestId } from "./routes/middleware";
import { addMonthsIso } from "./lib/ids";

const app = new Hono<AppBindings>();

app.use("*", withRequestId);

// Stripe must see the raw body, so it is mounted before any body parsing.
app.post("/api/stripe/webhook", (c) => handleWebhook(c.env, c.req.raw));

// Auth.js owns every route under /api/auth (magic link sign-in, callback, session, sign-out).
app.all("/api/auth/*", (c) => handleAuthRequest(c.req.raw, c.env));

app.get("/api/health", (c) => c.json({ ok: true, app: c.env.APP_NAME }));

app.route("/api/account", accountRoutes);
app.route("/api/billing", billingRoutes);
app.route("/api/generate", generateRoutes);
app.route("/api/scripts", scriptRoutes);
app.route("/api/style", styleRoutes);

app.all("/api/*", (c) => c.json({ error: "Not found." }, 404));

app.onError((error, c) => {
  console.error("Unhandled error", error);
  return c.json({ error: "Something went wrong. Please try again." }, 500);
});

// Everything else is the single-page frontend.
app.all("*", async (c) => {
  const url = new URL(c.req.url);
  const asset = await c.env.ASSETS.fetch(new Request(new URL("/index.html", url), c.req.raw));
  return new Response(asset.body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
});

/**
 * Backup quota reset. Stripe webhooks drive resets normally; this sweep catches
 * users whose period elapsed without a webhook (free tier, missed delivery).
 */
async function resetElapsedPeriods(env: Env): Promise<number> {
  const now = new Date();
  const result = await env.DB.prepare(
    `UPDATE token_quotas
        SET used_this_period = 0, period_start = ?, period_end = ?
      WHERE period_end IS NOT NULL AND period_end <= ?`
  )
    .bind(now.toISOString(), addMonthsIso(now, 1), now.toISOString())
    .run();
  return result.meta.changes ?? 0;
}

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      resetElapsedPeriods(env).then((count) => {
        if (count > 0) console.log(`Reset ${count} elapsed token quota period(s).`);
      })
    );
  },
} satisfies ExportedHandler<Env>;

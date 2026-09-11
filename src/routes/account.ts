import { Hono } from "hono";
import type { AppBindings } from "../env";
import { TIERS } from "../config";
import { getQuota, remainingTokens } from "../db/quotas";
import { recentLedger } from "../db/ledger";
import { getSubscription } from "../billing/stripe";
import { getStyleProfile } from "../db/style";
import { requireAuth } from "./middleware";

export const accountRoutes = new Hono<AppBindings>();

accountRoutes.use("*", requireAuth);

accountRoutes.get("/me", async (c) => {
  const user = c.get("user");
  const [quota, subscription, profile] = await Promise.all([
    getQuota(c.env, user.id),
    getSubscription(c.env, user.id),
    getStyleProfile(c.env, user.id),
  ]);

  return c.json({
    user: { id: user.id, email: user.email, name: user.name },
    quota: {
      tier: quota.tier,
      tierName: TIERS[quota.tier]?.name ?? quota.tier,
      monthlyAllowance: quota.monthly_allowance,
      usedThisPeriod: quota.used_this_period,
      remaining: remainingTokens(quota),
      periodStart: quota.period_start,
      periodEnd: quota.period_end,
    },
    subscription: {
      tier: subscription.tier,
      status: subscription.status,
      currentPeriodEnd: subscription.current_period_end,
      hasStripeSubscription: Boolean(subscription.stripe_subscription_id),
    },
    styleProfile: profile
      ? {
          sourceCount: profile.sourceCount,
          exemplarCount: profile.exemplars.length,
          updatedAt: profile.updatedAt,
          voiceProfile: profile.voiceProfile,
        }
      : null,
  });
});

accountRoutes.get("/usage", async (c) => {
  const user = c.get("user");
  const entries = await recentLedger(c.env, user.id, 25);
  return c.json({
    entries: entries.map((e) => ({
      id: e.id,
      requestId: e.request_id,
      purpose: e.purpose,
      model: e.model,
      tokens: e.prompt_tokens + e.completion_tokens,
      promptTokens: e.prompt_tokens,
      completionTokens: e.completion_tokens,
      createdAt: e.created_at,
    })),
  });
});

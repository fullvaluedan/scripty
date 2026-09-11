import { Hono } from "hono";
import type { AppBindings } from "../env";
import { isTier, TIERS } from "../config";
import { createCheckoutSession, createPortalSession } from "../billing/stripe";
import { requireAuth } from "./middleware";

export const billingRoutes = new Hono<AppBindings>();

/** Public: what the pricing page renders. */
billingRoutes.get("/tiers", (c) =>
  c.json({
    tiers: Object.values(TIERS).map((tier) => ({
      id: tier.id,
      name: tier.name,
      priceLabel: tier.priceLabel,
      monthlyAllowance: tier.monthlyAllowance,
      features: tier.features,
    })),
  })
);

billingRoutes.post("/checkout", requireAuth, async (c) => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => null)) as { tier?: unknown } | null;
  const tier = typeof body?.tier === "string" && isTier(body.tier) ? body.tier : null;

  if (!tier || tier === "free") return c.json({ error: "Choose a paid plan." }, 400);

  try {
    const url = await createCheckoutSession(c.env, { userId: user.id, email: user.email, tier });
    return c.json({ url });
  } catch (error) {
    return c.json({ error: (error as Error).message }, 500);
  }
});

billingRoutes.post("/portal", requireAuth, async (c) => {
  try {
    return c.json({ url: await createPortalSession(c.env, c.get("user").id) });
  } catch (error) {
    return c.json({ error: (error as Error).message }, 400);
  }
});

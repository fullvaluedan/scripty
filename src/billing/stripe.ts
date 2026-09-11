import Stripe from "stripe";
import type { Env } from "../env";
import { DEFAULT_TIER, TIERS, isTier, priceIdForTier, tierForPriceId, type Tier } from "../config";
import { applyTier } from "../db/quotas";
import { getUser, getUserByStripeCustomer, setStripeCustomerId } from "../db/users";
import { nowIso } from "../lib/ids";

export function stripeClient(env: Env): Stripe {
  // On Workers the SDK defaults to the fetch HTTP client and SubtleCrypto.
  return new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2 });
}

export interface SubscriptionRow {
  user_id: string;
  stripe_subscription_id: string | null;
  tier: Tier;
  status: string;
  current_period_end: string | null;
}

export async function getSubscription(env: Env, userId: string): Promise<SubscriptionRow> {
  const row = await env.DB.prepare(
    `SELECT user_id, stripe_subscription_id, tier, status, current_period_end
       FROM subscriptions WHERE user_id = ?`
  )
    .bind(userId)
    .first<SubscriptionRow>();

  return (
    row ?? {
      user_id: userId,
      stripe_subscription_id: null,
      tier: DEFAULT_TIER,
      status: "active",
      current_period_end: null,
    }
  );
}

async function upsertSubscription(
  env: Env,
  userId: string,
  args: { subscriptionId: string | null; tier: Tier; status: string; periodEnd: string | null }
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO subscriptions (user_id, stripe_subscription_id, tier, status, current_period_end, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       stripe_subscription_id = excluded.stripe_subscription_id,
       tier = excluded.tier,
       status = excluded.status,
       current_period_end = excluded.current_period_end,
       updated_at = excluded.updated_at`
  )
    .bind(userId, args.subscriptionId, args.tier, args.status, args.periodEnd, nowIso())
    .run();
}

/** Finds or creates the Stripe customer for a user and remembers its id. */
async function ensureCustomer(env: Env, userId: string, email: string): Promise<string> {
  const user = await getUser(env, userId);
  if (user?.stripe_customer_id) return user.stripe_customer_id;

  const customer = await stripeClient(env).customers.create({
    email,
    metadata: { user_id: userId },
  });
  await setStripeCustomerId(env, userId, customer.id);
  return customer.id;
}

export async function createCheckoutSession(
  env: Env,
  args: { userId: string; email: string; tier: Tier }
): Promise<string> {
  const priceId = priceIdForTier(env, args.tier);
  if (!priceId) {
    throw new Error(`No Stripe price configured for the ${args.tier} tier.`);
  }

  const customerId = await ensureCustomer(env, args.userId, args.email);
  const session = await stripeClient(env).checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: args.userId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${env.APP_URL}/dashboard?checkout=success`,
    cancel_url: `${env.APP_URL}/pricing?checkout=cancelled`,
    subscription_data: { metadata: { user_id: args.userId } },
    metadata: { user_id: args.userId, tier: args.tier },
  });

  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  return session.url;
}

export async function createPortalSession(env: Env, userId: string): Promise<string> {
  const user = await getUser(env, userId);
  if (!user?.stripe_customer_id) throw new Error("No billing account yet — subscribe first.");

  const session = await stripeClient(env).billingPortal.sessions.create({
    customer: user.stripe_customer_id,
    return_url: `${env.APP_URL}/dashboard`,
  });
  return session.url;
}

/** Verifies the signature against the RAW body, then applies the event. */
export async function handleWebhook(env: Env, request: Request): Promise<Response> {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing stripe-signature header", { status: 400 });

  const rawBody = await request.text();
  const stripe = stripeClient(env);

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    return new Response(`Signature verification failed: ${(error as Error).message}`, {
      status: 400,
    });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      const subscriptionId =
        typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      const userId =
        session.client_reference_id ??
        (typeof session.metadata?.user_id === "string" ? session.metadata.user_id : null);
      if (subscriptionId) {
        await syncSubscription(env, stripe, subscriptionId, userId, session.customer);
      }
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      await applySubscription(env, subscription, null);
      break;
    }
    case "invoice.paid": {
      // Renewal: reset the period so the quota starts fresh.
      const invoice = event.data.object as Stripe.Invoice & { subscription?: string | null };
      const subscriptionId =
        typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription ?? null;
      if (subscriptionId) {
        await syncSubscription(env, stripe, subscriptionId, null, invoice.customer);
      }
      break;
    }
    default:
      break;
  }

  return Response.json({ received: true });
}

async function syncSubscription(
  env: Env,
  stripe: Stripe,
  subscriptionId: string,
  userIdHint: string | null,
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null | undefined
): Promise<void> {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const customerId = typeof customer === "string" ? customer : customer?.id ?? null;
  await applySubscription(env, subscription, userIdHint, customerId);
}

async function applySubscription(
  env: Env,
  subscription: Stripe.Subscription,
  userIdHint: string | null,
  customerIdHint?: string | null
): Promise<void> {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id ?? customerIdHint ?? null;

  const userId = await resolveUserId(env, subscription, userIdHint, customerId);
  if (!userId) return;

  // Make sure future webhooks can find this user by customer id alone.
  if (customerId) {
    const user = await getUser(env, userId);
    if (user && user.stripe_customer_id !== customerId) {
      await setStripeCustomerId(env, userId, customerId);
    }
  }

  const item = subscription.items.data[0];
  const priceTier = tierForPriceId(env, item?.price?.id);
  const metadataTier =
    typeof subscription.metadata?.tier === "string" && isTier(subscription.metadata.tier)
      ? subscription.metadata.tier
      : null;

  const active = subscription.status === "active" || subscription.status === "trialing";
  const tier: Tier = active ? priceTier ?? metadataTier ?? DEFAULT_TIER : DEFAULT_TIER;

  const periodEndSeconds =
    item?.current_period_end ??
    (subscription as Stripe.Subscription & { current_period_end?: number }).current_period_end ??
    null;
  const periodEnd = periodEndSeconds ? new Date(periodEndSeconds * 1000).toISOString() : null;

  await upsertSubscription(env, userId, {
    subscriptionId: subscription.id,
    tier,
    status: subscription.status,
    periodEnd,
  });

  await applyTier(env, userId, tier, periodEnd);
}

async function resolveUserId(
  env: Env,
  subscription: Stripe.Subscription,
  userIdHint: string | null,
  customerId: string | null
): Promise<string | null> {
  if (userIdHint) return userIdHint;

  const metadataUser = subscription.metadata?.user_id;
  if (typeof metadataUser === "string" && metadataUser) return metadataUser;

  if (customerId) {
    const byCustomer = await getUserByStripeCustomer(env, customerId);
    if (byCustomer) return byCustomer.id;
  }

  const existing = await env.DB.prepare(
    `SELECT user_id FROM subscriptions WHERE stripe_subscription_id = ?`
  )
    .bind(subscription.id)
    .first<{ user_id: string }>();

  return existing?.user_id ?? null;
}

export { TIERS };

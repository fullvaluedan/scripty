import type { Env } from "../env";
import { DEFAULT_TIER, TIERS } from "../config";
import { addMonthsIso, nowIso } from "../lib/ids";

export interface UserRow {
  id: string;
  email: string | null;
  name: string | null;
  stripe_customer_id: string | null;
  created_at: string;
}

export function getUser(env: Env, userId: string): Promise<UserRow | null> {
  return env.DB.prepare(
    `SELECT id, email, name, stripe_customer_id, created_at FROM users WHERE id = ?`
  )
    .bind(userId)
    .first<UserRow>();
}

export function getUserByStripeCustomer(env: Env, customerId: string): Promise<UserRow | null> {
  return env.DB.prepare(
    `SELECT id, email, name, stripe_customer_id, created_at FROM users WHERE stripe_customer_id = ?`
  )
    .bind(customerId)
    .first<UserRow>();
}

export async function setStripeCustomerId(env: Env, userId: string, customerId: string): Promise<void> {
  await env.DB.prepare(`UPDATE users SET stripe_customer_id = ? WHERE id = ?`)
    .bind(customerId, userId)
    .run();
}

/** Idempotently gives a user a free-tier subscription row and a token quota. */
export async function ensureUserProvisioned(env: Env, userId: string): Promise<void> {
  const start = new Date();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO subscriptions (user_id, tier, status, updated_at)
       VALUES (?, ?, 'active', ?)
       ON CONFLICT(user_id) DO NOTHING`
    ).bind(userId, DEFAULT_TIER, nowIso()),
    env.DB.prepare(
      `INSERT INTO token_quotas (user_id, tier, monthly_allowance, used_this_period, period_start, period_end)
       VALUES (?, ?, ?, 0, ?, ?)
       ON CONFLICT(user_id) DO NOTHING`
    ).bind(
      userId,
      DEFAULT_TIER,
      TIERS[DEFAULT_TIER].monthlyAllowance,
      start.toISOString(),
      addMonthsIso(start, 1)
    ),
  ]);
}

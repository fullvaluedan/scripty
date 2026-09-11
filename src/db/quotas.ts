import type { Env } from "../env";
import { TIERS, type Tier } from "../config";
import { addMonthsIso, newId, nowIso } from "../lib/ids";
import { ensureUserProvisioned } from "./users";

export interface QuotaRow {
  user_id: string;
  tier: Tier;
  monthly_allowance: number;
  used_this_period: number;
  period_start: string;
  period_end: string | null;
}

export class QuotaExceededError extends Error {
  constructor(
    public readonly remaining: number,
    public readonly needed: number,
    public readonly tier: Tier
  ) {
    super(
      `Token quota exhausted: ${remaining} tokens remaining, ~${needed} needed. Upgrade your plan to continue.`
    );
    this.name = "QuotaExceededError";
  }
}

/** Reads the quota row, provisioning and rolling the period forward when needed. */
export async function getQuota(env: Env, userId: string): Promise<QuotaRow> {
  let row = await env.DB.prepare(`SELECT * FROM token_quotas WHERE user_id = ?`)
    .bind(userId)
    .first<QuotaRow>();

  if (!row) {
    await ensureUserProvisioned(env, userId);
    row = await env.DB.prepare(`SELECT * FROM token_quotas WHERE user_id = ?`)
      .bind(userId)
      .first<QuotaRow>();
  }
  if (!row) throw new Error(`Could not provision a token quota for user ${userId}`);

  return rollPeriodIfElapsed(env, row);
}

/**
 * Backup for the Stripe-driven reset: if the stored period has ended, start a
 * fresh one. The scheduled Worker calls this for every user as a safety net.
 */
export async function rollPeriodIfElapsed(env: Env, row: QuotaRow): Promise<QuotaRow> {
  if (!row.period_end || new Date(row.period_end).getTime() > Date.now()) return row;

  const start = new Date();
  const periodStart = start.toISOString();
  const periodEnd = addMonthsIso(start, 1);
  await env.DB.prepare(
    `UPDATE token_quotas SET used_this_period = 0, period_start = ?, period_end = ? WHERE user_id = ?`
  )
    .bind(periodStart, periodEnd, row.user_id)
    .run();

  return { ...row, used_this_period: 0, period_start: periodStart, period_end: periodEnd };
}

export function remainingTokens(row: QuotaRow): number {
  return Math.max(0, row.monthly_allowance - row.used_this_period);
}

/**
 * Hard gate in front of every LLM call: throws when the estimated cost does not
 * fit inside what is left of the period.
 */
export async function reserve(env: Env, userId: string, estimate: number): Promise<QuotaRow> {
  const quota = await getQuota(env, userId);
  const remaining = remainingTokens(quota);
  if (remaining <= 0 || remaining < estimate) {
    throw new QuotaExceededError(remaining, estimate, quota.tier);
  }
  return quota;
}

/** Records real usage after a call: one ledger row plus the quota decrement. */
export async function commitUsage(
  env: Env,
  args: {
    userId: string;
    requestId: string;
    purpose: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
  }
): Promise<void> {
  const total = args.promptTokens + args.completionTokens;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO token_ledger (id, user_id, request_id, purpose, model, prompt_tokens, completion_tokens, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      newId("tl"),
      args.userId,
      args.requestId,
      args.purpose,
      args.model,
      args.promptTokens,
      args.completionTokens,
      nowIso()
    ),
    env.DB.prepare(
      `UPDATE token_quotas SET used_this_period = used_this_period + ? WHERE user_id = ?`
    ).bind(total, args.userId),
  ]);
}

/** Applies a tier change from Stripe and restarts the period. */
export async function applyTier(
  env: Env,
  userId: string,
  tier: Tier,
  periodEndIso: string | null
): Promise<void> {
  const start = new Date();
  await env.DB.prepare(
    `UPDATE token_quotas
        SET tier = ?, monthly_allowance = ?, used_this_period = 0, period_start = ?, period_end = ?
      WHERE user_id = ?`
  )
    .bind(
      tier,
      TIERS[tier].monthlyAllowance,
      start.toISOString(),
      periodEndIso ?? addMonthsIso(start, 1),
      userId
    )
    .run();
}

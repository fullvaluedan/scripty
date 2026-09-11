import type { Env } from "./env";

export type Tier = "free" | "creator" | "pro";

export interface TierConfig {
  id: Tier;
  name: string;
  priceLabel: string;
  monthlyAllowance: number;
  /** Env key holding the Stripe price id. Free tier has none. */
  priceEnvKey?: "STRIPE_PRICE_CREATOR" | "STRIPE_PRICE_PRO";
  features: string[];
}

/** Tiers are configurable here — allowances and Stripe prices are read from env. */
export const TIERS: Record<Tier, TierConfig> = {
  free: {
    id: "free",
    name: "Free",
    priceLabel: "$0",
    monthlyAllowance: 10_000,
    features: ["10,000 tokens / month", "Full verification layer", "1 style profile"],
  },
  creator: {
    id: "creator",
    name: "Creator",
    priceLabel: "$19/mo",
    monthlyAllowance: 500_000,
    priceEnvKey: "STRIPE_PRICE_CREATOR",
    features: ["500,000 tokens / month", "Unlimited scripts", "Auto-rewrite up to 3 rounds"],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceLabel: "$49/mo",
    monthlyAllowance: 2_000_000,
    priceEnvKey: "STRIPE_PRICE_PRO",
    features: ["2,000,000 tokens / month", "Priority generation", "Everything in Creator"],
  },
};

export const DEFAULT_TIER: Tier = "free";

export function isTier(value: string): value is Tier {
  return value === "free" || value === "creator" || value === "pro";
}

export function tierForPriceId(env: Env, priceId: string | null | undefined): Tier | null {
  if (!priceId) return null;
  if (env.STRIPE_PRICE_CREATOR && priceId === env.STRIPE_PRICE_CREATOR) return "creator";
  if (env.STRIPE_PRICE_PRO && priceId === env.STRIPE_PRICE_PRO) return "pro";
  return null;
}

export function priceIdForTier(env: Env, tier: Tier): string | null {
  const key = TIERS[tier].priceEnvKey;
  if (!key) return null;
  return env[key] ?? null;
}

/** Verification thresholds. */
export const PASS_THRESHOLD = 7;
export const MAX_REWRITE_ROUNDS = 3;

/** Rough words-per-minute used to turn a target duration into a word count. */
export const WORDS_PER_MINUTE = 150;

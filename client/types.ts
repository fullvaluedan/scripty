export interface Me {
  user: { id: string; email: string; name: string | null };
  quota: {
    tier: string;
    tierName: string;
    monthlyAllowance: number;
    usedThisPeriod: number;
    remaining: number;
    periodStart: string;
    periodEnd: string | null;
  };
  subscription: {
    tier: string;
    status: string;
    currentPeriodEnd: string | null;
    hasStripeSubscription: boolean;
  };
  styleProfile: {
    sourceCount: number;
    exemplarCount: number;
    updatedAt: string;
    voiceProfile: Record<string, unknown>;
  } | null;
}

export interface CheckResult {
  name: string;
  score: number;
  passed: boolean;
  feedback: string;
}

export interface Verification {
  passed: boolean;
  rounds: number;
  averageScore: number;
  checks: CheckResult[];
  verdict: string;
}

export interface ScriptSummary {
  id: string;
  title: string;
  format: "long" | "shorts";
  passed: boolean;
  rounds: number;
  tokenCost: number;
  status: string;
  averageScore: number | null;
  createdAt: string;
}

export interface ScriptDetail {
  id: string;
  title: string;
  format: "long" | "shorts";
  brief: {
    topic: string;
    format: string;
    targetDurationSeconds: number;
    goal: string;
    cta: string;
    keyPoints: string[];
    notes?: string;
  };
  content: string;
  verification: Verification | null;
  passed: boolean;
  rounds: number;
  tokenCost: number;
  status: string;
  createdAt: string;
}

export interface TierInfo {
  id: string;
  name: string;
  priceLabel: string;
  monthlyAllowance: number;
  features: string[];
}

import type { Env } from "../env";
import type { Brief } from "../generate/brief";
import type { MeteredLlm } from "../llm/metering";
import type { StyleProfile } from "../db/style";
import type { JudgeReport } from "./judge";

/** What every check module returns. Score is 1-10; 0 means "could not evaluate". */
export interface CheckResult {
  name: string;
  score: number;
  passed: boolean;
  feedback: string;
}

export type CheckKind = "goal" | "quality" | "hygiene";

export interface CheckContext {
  env: Env;
  userId: string;
  requestId: string;
  brief: Brief;
  script: string;
  profile: StyleProfile | null;
  llm: MeteredLlm;
  /**
   * One shared LLM judging pass per round. Quality checks read their own
   * dimension from it instead of each paying for a separate call.
   */
  judge: () => Promise<JudgeReport>;
}

export interface Check {
  /** Stable id used in the UI and in stored verification JSON. */
  id: string;
  name: string;
  kind: CheckKind;
  run(ctx: CheckContext): Promise<CheckResult>;
}

export interface VerificationResult {
  passed: boolean;
  rounds: number;
  averageScore: number;
  checks: CheckResult[];
  /** Human-readable summary of why the script passed or failed. */
  verdict: string;
}

import { MAX_REWRITE_ROUNDS } from "../config";
import type { Env } from "../env";
import { getStyleProfile } from "../db/style";
import { MeteredLlm } from "../llm/metering";
import { critique as formatCritique, runChecks, summarize } from "../checks";
import type { CheckContext, VerificationResult } from "../checks/types";
import { runJudge, type JudgeReport } from "../checks/judge";
import type { Brief } from "./brief";
import {
  buildHumanizePrompt,
  buildRewritePrompt,
  buildSystemPrompt,
  buildUserPrompt,
  HUMANIZE_SYSTEM,
} from "./prompts";

export type PipelineEvent =
  | { type: "status"; stage: string; message: string }
  | { type: "draft"; round: number; content: string }
  | { type: "verification"; round: number; result: VerificationResult }
  | { type: "done"; content: string; verification: VerificationResult; rounds: number; tokenCost: number }
  | { type: "error"; message: string };

export interface PipelineResult {
  content: string;
  verification: VerificationResult;
  rounds: number;
  tokenCost: number;
}

export interface PipelineArgs {
  userId: string;
  requestId: string;
  brief: Brief;
  onEvent?: (event: PipelineEvent) => void | Promise<void>;
  llm?: MeteredLlm;
}

/**
 * Brief in, verified script out.
 *
 * Draft -> verify -> (rewrite with the critique fed back | humanising pass)
 * up to MAX_REWRITE_ROUNDS times. Every model call goes through MeteredLlm,
 * so there is no unmetered path through this function.
 */
export async function generateVerifiedScript(
  env: Env,
  args: PipelineArgs
): Promise<PipelineResult> {
  const emit = async (event: PipelineEvent) => {
    await args.onEvent?.(event);
  };

  const llm = args.llm ?? new MeteredLlm(env);
  const profile = await getStyleProfile(env, args.userId);

  await emit({
    type: "status",
    stage: "profile",
    message: profile
      ? `Writing in your voice (${profile.sourceCount} reference scripts, ${profile.exemplars.length} exemplars).`
      : "No style profile found — using a neutral spoken voice. Upload reference scripts for your own voice.",
  });

  const systemPrompt = buildSystemPrompt(profile, args.brief);

  await emit({ type: "status", stage: "drafting", message: "Writing the first draft…" });
  let content = (
    await llm.generate({
      userId: args.userId,
      requestId: args.requestId,
      purpose: "generate",
      systemPrompt,
      userPrompt: buildUserPrompt(args.brief),
      options: { temperature: 0.85, maxTokens: maxTokensFor(args.brief) },
    })
  ).text;

  let round = 1;
  await emit({ type: "draft", round, content });

  let verification = await verify(env, { ...args, llm }, profile, content, round);
  await emit({ type: "verification", round, result: verification });

  while (!verification.passed && round <= MAX_REWRITE_ROUNDS) {
    const failed = verification.checks.filter((c) => !c.passed);
    const onlyHygiene = failed.every((c) => c.name.includes("human") || c.name.includes("voice"));

    await emit({
      type: "status",
      stage: "rewriting",
      message: onlyHygiene
        ? `Round ${round + 1}: humanising pass — the draft reads as generic AI writing.`
        : `Round ${round + 1}: rewriting to fix ${failed.length} failed check${failed.length === 1 ? "" : "s"}.`,
    });

    content = (
      await llm.generate({
        userId: args.userId,
        requestId: args.requestId,
        purpose: onlyHygiene ? "humanize" : "rewrite",
        systemPrompt: onlyHygiene ? HUMANIZE_SYSTEM : systemPrompt,
        userPrompt: onlyHygiene
          ? buildHumanizePrompt(content, profile)
          : buildRewritePrompt(args.brief, content, formatCritique(verification.checks)),
        options: { temperature: 0.7, maxTokens: maxTokensFor(args.brief) },
      })
    ).text;

    round += 1;
    await emit({ type: "draft", round, content });

    verification = await verify(env, { ...args, llm }, profile, content, round);
    await emit({ type: "verification", round, result: verification });
  }

  const result: PipelineResult = {
    content,
    verification,
    rounds: round,
    tokenCost: llm.totalTokens,
  };
  await emit({ type: "done", ...result });
  return result;
}

async function verify(
  env: Env,
  args: PipelineArgs & { llm: MeteredLlm },
  profile: Awaited<ReturnType<typeof getStyleProfile>>,
  script: string,
  round: number
): Promise<VerificationResult> {
  // One judging pass per round, shared by every LLM-judged check.
  let judgePromise: Promise<JudgeReport> | null = null;

  const ctx: CheckContext = {
    env,
    userId: args.userId,
    requestId: args.requestId,
    brief: args.brief,
    script,
    profile,
    llm: args.llm,
    judge: () => {
      judgePromise ??= runJudge({
        llm: args.llm,
        userId: args.userId,
        requestId: args.requestId,
        brief: args.brief,
        script,
        model: env.META_MODEL_JUDGE_NAME || undefined,
      });
      return judgePromise;
    },
  };

  return summarize(await runChecks(ctx), round);
}

function maxTokensFor(brief: Brief): number {
  // ~150 spoken words per minute, ~1.4 tokens per word, with headroom.
  const words = (brief.targetDurationSeconds / 60) * 150;
  return Math.min(8000, Math.max(600, Math.ceil(words * 1.4 * 1.6)));
}

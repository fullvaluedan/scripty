import type { Env } from "../env";
import { commitUsage, reserve } from "../db/quotas";
import {
  createMetaModelClient,
  estimateTokens,
  type GenerateOptions,
  type LlmClient,
  type LlmResult,
} from "./client";

export interface MeteredCall {
  userId: string;
  requestId: string;
  /** What the tokens were spent on: generate | rewrite | judge | humanize | style-analysis. */
  purpose: string;
  systemPrompt: string;
  userPrompt: string;
  options?: GenerateOptions;
}

/**
 * The ONLY way the app is allowed to call the model.
 *
 * 1. reserve — refuses the call when the estimated cost does not fit the quota
 * 2. call    — hits the provider
 * 3. commit  — writes a token_ledger row and decrements the quota
 */
export class MeteredLlm {
  private readonly client: LlmClient;
  /** Tokens spent by every call made through this instance. */
  public totalTokens = 0;

  constructor(private readonly env: Env, client?: LlmClient) {
    this.client = client ?? createMetaModelClient(env);
  }

  async generate(call: MeteredCall): Promise<LlmResult> {
    const estimate =
      estimateTokens(call.systemPrompt + call.userPrompt) +
      Math.ceil((call.options?.maxTokens ?? 2048) / 2);

    await reserve(this.env, call.userId, estimate);

    const result = await this.client.generateText(
      call.systemPrompt,
      call.userPrompt,
      call.options
    );

    await commitUsage(this.env, {
      userId: call.userId,
      requestId: call.requestId,
      purpose: call.purpose,
      model: result.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
    });

    this.totalTokens += result.usage.promptTokens + result.usage.completionTokens;
    return result;
  }
}

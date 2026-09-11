import type { Env } from "../env";

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
}

export interface LlmResult {
  text: string;
  usage: LlmUsage;
  model: string;
}

export interface GenerateOptions {
  /** Overrides the default model for this call (e.g. the judge model). */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

/**
 * The single seam every LLM call goes through. Swapping providers means
 * providing a different implementation of this interface — nothing else moves.
 */
export interface LlmClient {
  generateText(systemPrompt: string, userPrompt: string, options?: GenerateOptions): Promise<LlmResult>;
}

/** Cheap pre-call estimate (~4 characters per token) used for quota reservation. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export class LlmError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "LlmError";
  }
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string }; text?: string }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
}

/**
 * Meta Model API client (https://dev.meta.ai, Muse models).
 * Uses the chat-completions shape; the base URL and model names are vars so a
 * different endpoint can be pointed at without code changes.
 */
export function createMetaModelClient(env: Env): LlmClient {
  const baseUrl = (env.META_MODEL_BASE_URL || "https://dev.meta.ai").replace(/\/+$/, "");
  const defaultModel = env.META_MODEL_NAME || "muse-large";

  return {
    async generateText(systemPrompt, userPrompt, options = {}) {
      const model = options.model ?? defaultModel;
      const body = {
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: options.temperature ?? 0.8,
        max_tokens: options.maxTokens ?? 4096,
      };

      let response: Response;
      try {
        response = await fetch(`${baseUrl}/v1/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${env.META_MODEL_API_KEY}`,
          },
          body: JSON.stringify(body),
          signal: options.signal,
        });
      } catch (cause) {
        throw new LlmError(`Could not reach the model API: ${(cause as Error).message}`);
      }

      if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        throw new LlmError(`Model API returned ${response.status}: ${detail}`, response.status);
      }

      const json = (await response.json()) as ChatCompletionResponse;
      const choice = json.choices?.[0];
      const text = (choice?.message?.content ?? choice?.text ?? "").trim();
      if (!text) throw new LlmError("Model API returned an empty completion");

      // Fall back to an estimate when the provider omits usage.
      const promptTokens =
        json.usage?.prompt_tokens ?? estimateTokens(systemPrompt + userPrompt);
      const completionTokens = json.usage?.completion_tokens ?? estimateTokens(text);

      return { text, usage: { promptTokens, completionTokens }, model: json.model ?? model };
    },
  };
}

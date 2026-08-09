import { ProviderError } from "../errors.js";
import type {
  Provider,
  ProviderPrompt,
  ProviderResult,
  TokenUsage,
} from "../types.js";
import { isRecord, numeric, postJson } from "./http.js";

export interface GeminiProviderConfig {
  apiKey: string | undefined;
  apiBaseUrl: string;
  model: string;
  timeoutMs: number;
}

export class GeminiProvider implements Provider {
  readonly model: string;

  constructor(
    private readonly config: GeminiProviderConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.model = config.model;
  }

  async run(prompt: ProviderPrompt): Promise<ProviderResult> {
    if (!this.config.apiKey) {
      throw new ProviderError(
        "missing_api_key",
        "Gemini is not configured. Set GEMINI_API_KEY and restart the MCP client.",
        false,
      );
    }

    const baseUrl = this.config.apiBaseUrl.replace(/\/+$/, "");
    const url = `${baseUrl}/models/${encodeURIComponent(
      this.config.model,
    )}:generateContent`;
    const payload = await postJson(
      "Gemini",
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": this.config.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt.system }] },
          contents: [{ role: "user", parts: [{ text: prompt.user }] }],
          generationConfig: {
            maxOutputTokens: prompt.controls.maxOutputTokens,
            thinkingConfig: {
              thinkingLevel: prompt.controls.thinkingLevel,
            },
          },
        }),
      },
      this.config.timeoutMs,
      this.fetchImpl,
    );

    if (!isRecord(payload)) return this.malformed();
    const candidates = payload.candidates;
    const first = Array.isArray(candidates) ? candidates[0] : undefined;
    const content = isRecord(first) ? first.content : undefined;
    const parts = isRecord(content) ? content.parts : undefined;
    const result = Array.isArray(parts)
      ? parts
          .map((part) =>
            isRecord(part) && typeof part.text === "string" ? part.text : "",
          )
          .join("")
      : "";
    if (result.trim() === "") return this.malformed();

    const usage = this.readUsage(payload.usageMetadata);
    const response: ProviderResult = {
      result,
      model:
        typeof payload.modelVersion === "string"
          ? payload.modelVersion
          : this.model,
    };
    if (usage) response.usage = usage;
    return response;
  }

  private readUsage(value: unknown): TokenUsage | undefined {
    if (!isRecord(value)) return undefined;
    const input_tokens = numeric(value.promptTokenCount);
    const output_tokens = numeric(value.candidatesTokenCount);
    const thinking_tokens = numeric(value.thoughtsTokenCount);
    const total_tokens = numeric(value.totalTokenCount);
    if (
      input_tokens === undefined &&
      output_tokens === undefined &&
      thinking_tokens === undefined &&
      total_tokens === undefined
    ) {
      return undefined;
    }
    return { input_tokens, output_tokens, thinking_tokens, total_tokens };
  }

  private malformed(): never {
    throw new ProviderError(
      "malformed_response",
      "Gemini returned a response without usable text.",
      false,
    );
  }
}

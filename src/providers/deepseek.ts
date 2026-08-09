import { ProviderError } from "../errors.js";
import type {
  Provider,
  ProviderPrompt,
  ProviderResult,
  TokenUsage,
} from "../types.js";
import { isRecord, numeric, postJson } from "./http.js";

export interface DeepSeekProviderConfig {
  apiKey: string | undefined;
  apiUrl: string;
  model: string;
  timeoutMs: number;
}

export class DeepSeekProvider implements Provider {
  readonly model: string;

  constructor(
    private readonly config: DeepSeekProviderConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.model = config.model;
  }

  async run(prompt: ProviderPrompt): Promise<ProviderResult> {
    if (!this.config.apiKey) {
      throw new ProviderError(
        "missing_api_key",
        "DeepSeek is not configured. Set DEEPSEEK_API_KEY and restart the MCP client.",
        false,
      );
    }

    const payload = await postJson(
      "DeepSeek",
      this.config.apiUrl,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.config.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            { role: "system", content: prompt.system },
            { role: "user", content: prompt.user },
          ],
        }),
      },
      this.config.timeoutMs,
      this.fetchImpl,
    );

    if (!isRecord(payload)) return this.malformed();
    const choices = payload.choices;
    const first = Array.isArray(choices) ? choices[0] : undefined;
    const message = isRecord(first) ? first.message : undefined;
    const result = isRecord(message) ? message.content : undefined;
    if (typeof result !== "string" || result.trim() === "") {
      return this.malformed();
    }

    const usage = this.readUsage(payload.usage);
    const response: ProviderResult = {
      result,
      model: typeof payload.model === "string" ? payload.model : this.model,
    };
    if (usage) response.usage = usage;
    return response;
  }

  private readUsage(value: unknown): TokenUsage | undefined {
    if (!isRecord(value)) return undefined;
    const input_tokens = numeric(value.prompt_tokens);
    const output_tokens = numeric(value.completion_tokens);
    const total_tokens = numeric(value.total_tokens);
    if (
      input_tokens === undefined &&
      output_tokens === undefined &&
      total_tokens === undefined
    ) {
      return undefined;
    }
    return { input_tokens, output_tokens, total_tokens };
  }

  private malformed(): never {
    throw new ProviderError(
      "malformed_response",
      "DeepSeek returned a response without usable text.",
      false,
    );
  }
}

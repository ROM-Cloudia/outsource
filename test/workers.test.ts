import { describe, expect, it, vi } from "vitest";

import { ProviderError } from "../src/errors.js";
import type { LocalLogger, Provider } from "../src/types.js";
import {
  DEEPSEEK_SYSTEM_PROMPT,
  GEMINI_SYSTEM_PROMPT,
} from "../src/workers/prompts.js";
import { createWorker } from "../src/workers/worker.js";

describe("createWorker", () => {
  it("composes labelled context and returns a structured success", async () => {
    const provider: Provider = {
      model: "deep-model",
      run: vi.fn().mockResolvedValue({
        result: "patch",
        model: "deep-model",
        usage: { input_tokens: 8, output_tokens: 4, total_tokens: 12 },
      }),
    };
    const logger: LocalLogger = { log: vi.fn().mockResolvedValue(undefined) };
    const worker = createWorker({
      name: "deepseek",
      tool: "deepseek_worker",
      systemPrompt: DEEPSEEK_SYSTEM_PROMPT,
      provider,
      logger,
      now: vi
        .fn<() => number>()
        .mockReturnValueOnce(1000)
        .mockReturnValueOnce(1025),
    });

    await expect(
      worker.run({
        task: "Implement handlers",
        context: [
          { label: "Existing implementation", content: "users.ts" },
          { label: "API contract", content: "REST spec" },
        ],
        instructions: "Return complete files",
      }),
    ).resolves.toEqual({
      ok: true,
      worker: "deepseek",
      result: "patch",
      model: "deep-model",
      usage: { input_tokens: 8, output_tokens: 4, total_tokens: 12 },
    });

    expect(provider.run).toHaveBeenCalledWith({
      system: DEEPSEEK_SYSTEM_PROMPT,
      user: [
        "## Delegated task",
        "Implement handlers",
        "",
        "## Context: Existing implementation",
        "users.ts",
        "",
        "## Context: API contract",
        "REST spec",
        "",
        "## Additional instructions",
        "Return complete files",
      ].join("\n"),
    });
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, durationMs: 25 }),
    );
  });

  it("returns a sanitized typed failure and logs it", async () => {
    const provider: Provider = {
      model: "gem-model",
      run: vi
        .fn()
        .mockRejectedValue(
          new ProviderError("rate_limited", "Gemini rate limit reached.", true),
        ),
    };
    const logger: LocalLogger = { log: vi.fn().mockResolvedValue(undefined) };
    const worker = createWorker({
      name: "gemini",
      tool: "gemini_worker",
      systemPrompt: GEMINI_SYSTEM_PROMPT,
      provider,
      logger,
    });

    await expect(worker.run({ task: "Inspect files" })).resolves.toEqual({
      ok: false,
      worker: "gemini",
      model: "gem-model",
      error: {
        code: "rate_limited",
        message: "Gemini rate limit reached.",
        retryable: true,
      },
    });
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, errorCode: "rate_limited" }),
    );
  });
});

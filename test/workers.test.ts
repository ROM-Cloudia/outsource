import { describe, expect, it, vi } from "vitest";

import { ProviderError } from "../src/errors.js";
import type { LocalLogger, Provider } from "../src/types.js";
import { GEMINI_SYSTEM_PROMPT } from "../src/workers/prompts.js";
import { createWorker } from "../src/workers/worker.js";

const callId = "11111111-1111-4111-8111-111111111111";
const policy = {
  defaultThinkingLevel: "minimal" as const,
  maxThinkingLevel: "medium" as const,
  defaultMaxOutputTokens: 2048,
  maxOutputTokens: 4096,
};

function workerOptions(provider: Provider, logger: LocalLogger) {
  return {
    name: "gemini" as const,
    tool: "gemini_worker" as const,
    systemPrompt: GEMINI_SYSTEM_PROMPT,
    provider,
    logger,
    policy,
    createCallId: () => callId,
  };
}

describe("createWorker", () => {
  it("resolves controls, composes context, and correlates success", async () => {
    const provider: Provider = {
      model: "gemini-3.5-flash-lite",
      run: vi.fn().mockResolvedValue({
        result: "inventory",
        model: "gemini-3.5-flash-lite-001",
        usage: {
          input_tokens: 8,
          output_tokens: 4,
          thinking_tokens: 3,
          total_tokens: 15,
        },
      }),
    };
    const logger: LocalLogger = { log: vi.fn().mockResolvedValue(undefined) };
    const worker = createWorker({
      ...workerOptions(provider, logger),
      now: vi
        .fn<() => number>()
        .mockReturnValueOnce(1000)
        .mockReturnValueOnce(1025),
    });

    await expect(
      worker.run({
        task: "Inventory handlers",
        context: [
          { label: "Implementation", content: "users.ts" },
          { label: "Contract", content: "REST spec" },
        ],
        instructions: "Return a table",
        thinking_level: "low",
        max_output_tokens: 1024,
      }),
    ).resolves.toEqual({
      ok: true,
      call_id: callId,
      worker: "gemini",
      result: "inventory",
      model: "gemini-3.5-flash-lite-001",
      usage: {
        input_tokens: 8,
        output_tokens: 4,
        thinking_tokens: 3,
        total_tokens: 15,
      },
    });

    expect(provider.run).toHaveBeenCalledWith({
      system: GEMINI_SYSTEM_PROMPT,
      user: [
        "## Delegated task",
        "Inventory handlers",
        "",
        "## Context: Implementation",
        "users.ts",
        "",
        "## Context: Contract",
        "REST spec",
        "",
        "## Additional instructions",
        "Return a table",
      ].join("\n"),
      controls: { thinkingLevel: "low", maxOutputTokens: 1024 },
    });
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({
        callId,
        success: true,
        durationMs: 25,
        usage: expect.objectContaining({ thinking_tokens: 3 }),
      }),
    );
  });

  it("correlates a sanitized provider failure", async () => {
    const provider: Provider = {
      model: "gemini-3.5-flash-lite",
      run: vi
        .fn()
        .mockRejectedValue(
          new ProviderError("rate_limited", "Gemini rate limit reached.", true),
        ),
    };
    const logger: LocalLogger = { log: vi.fn().mockResolvedValue(undefined) };
    const worker = createWorker(workerOptions(provider, logger));

    await expect(worker.run({ task: "Inspect files" })).resolves.toEqual({
      ok: false,
      call_id: callId,
      worker: "gemini",
      model: "gemini-3.5-flash-lite",
      error: {
        code: "rate_limited",
        message: "Gemini rate limit reached.",
        retryable: true,
      },
    });
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({
        callId,
        success: false,
        errorCode: "rate_limited",
      }),
    );
  });

  it("rejects over-ceiling caller controls before contacting Gemini", async () => {
    const provider: Provider = {
      model: "gemini-3.5-flash-lite",
      run: vi.fn(),
    };
    const logger: LocalLogger = { log: vi.fn().mockResolvedValue(undefined) };
    const worker = createWorker(workerOptions(provider, logger));

    await expect(
      worker.run({ task: "Inspect files", thinking_level: "high" }),
    ).resolves.toMatchObject({
      ok: false,
      call_id: callId,
      error: { code: "invalid_request", retryable: false },
    });
    expect(provider.run).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({ callId, errorCode: "invalid_request" }),
    );
  });
});

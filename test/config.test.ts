import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { loadConfig, resolveGeminiControls } from "../src/config.js";

describe("loadConfig", () => {
  it("uses bounded Flash-Lite defaults without requiring a key", () => {
    const config = loadConfig({});

    expect(config.gemini).toEqual({
      apiKey: undefined,
      apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-3.5-flash-lite",
      policy: {
        defaultThinkingLevel: "minimal",
        maxThinkingLevel: "high",
        defaultMaxOutputTokens: 8192,
        maxOutputTokens: 32768,
      },
    });
    expect(config.timeoutMs).toBe(120_000);
    expect(config.log.debug).toBe(false);
    expect(config.log.filePath).toBe(resolve("logs", "worker-calls.jsonl"));
  });

  it("honors Gemini policy, endpoint, timeout, and logging overrides", () => {
    const config = loadConfig({
      GEMINI_API_KEY: "gem-key",
      GEMINI_API_BASE_URL: "https://gem.example/v1beta/",
      GEMINI_MODEL: "gem-custom",
      GEMINI_DEFAULT_THINKING_LEVEL: "low",
      GEMINI_MAX_THINKING_LEVEL: "medium",
      GEMINI_DEFAULT_MAX_OUTPUT_TOKENS: "2048",
      GEMINI_MAX_OUTPUT_TOKENS: "4096",
      WORKER_LOG_DEBUG: "true",
      WORKER_LOG_FILE: "custom.jsonl",
      WORKER_TIMEOUT_MS: "45000",
    });

    expect(config.gemini).toEqual({
      apiKey: "gem-key",
      apiBaseUrl: "https://gem.example/v1beta",
      model: "gem-custom",
      policy: {
        defaultThinkingLevel: "low",
        maxThinkingLevel: "medium",
        defaultMaxOutputTokens: 2048,
        maxOutputTokens: 4096,
      },
    });
    expect(config.timeoutMs).toBe(45_000);
    expect(config.log).toEqual({
      filePath: resolve("custom.jsonl"),
      debug: true,
    });
  });

  it.each([
    [{ WORKER_TIMEOUT_MS: "nope" }, "WORKER_TIMEOUT_MS"],
    [
      { GEMINI_DEFAULT_THINKING_LEVEL: "extreme" },
      "GEMINI_DEFAULT_THINKING_LEVEL",
    ],
    [{ GEMINI_MAX_THINKING_LEVEL: "off" }, "GEMINI_MAX_THINKING_LEVEL"],
    [
      { GEMINI_DEFAULT_MAX_OUTPUT_TOKENS: "0" },
      "GEMINI_DEFAULT_MAX_OUTPUT_TOKENS",
    ],
    [{ GEMINI_MAX_OUTPUT_TOKENS: "1.5" }, "GEMINI_MAX_OUTPUT_TOKENS"],
  ])("rejects invalid environment policy %#", (env, variable) => {
    expect(() => loadConfig(env)).toThrow(variable);
  });

  it("rejects defaults above their environment ceilings", () => {
    expect(() =>
      loadConfig({
        GEMINI_DEFAULT_THINKING_LEVEL: "high",
        GEMINI_MAX_THINKING_LEVEL: "medium",
      }),
    ).toThrow("default thinking level");
    expect(() =>
      loadConfig({
        GEMINI_DEFAULT_MAX_OUTPUT_TOKENS: "4096",
        GEMINI_MAX_OUTPUT_TOKENS: "2048",
      }),
    ).toThrow("default output-token limit");
  });
});

describe("resolveGeminiControls", () => {
  const policy = {
    defaultThinkingLevel: "minimal" as const,
    maxThinkingLevel: "medium" as const,
    defaultMaxOutputTokens: 2048,
    maxOutputTokens: 4096,
  };

  it("uses caller choices when they are within policy", () => {
    expect(
      resolveGeminiControls(
        {
          task: "Classify records",
          thinking_level: "low",
          max_output_tokens: 1024,
        },
        policy,
      ),
    ).toEqual({ thinkingLevel: "low", maxOutputTokens: 1024 });
  });

  it("uses environment defaults when the caller omits controls", () => {
    expect(resolveGeminiControls({ task: "Classify records" }, policy)).toEqual(
      { thinkingLevel: "minimal", maxOutputTokens: 2048 },
    );
  });

  it.each([
    [{ task: "Classify", thinking_level: "high" as const }, "thinking_level"],
    [{ task: "Classify", max_output_tokens: 4097 }, "max_output_tokens"],
    [{ task: "Classify", max_output_tokens: 0 }, "max_output_tokens"],
  ])("rejects caller controls outside policy %#", (input, field) => {
    expect(() => resolveGeminiControls(input, policy)).toThrow(field);
  });
});

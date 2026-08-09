import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses sensible defaults without requiring keys at startup", () => {
    const config = loadConfig({});

    expect(config.deepseek).toEqual({
      apiKey: undefined,
      apiUrl: "https://api.deepseek.com/chat/completions",
      model: "deepseek-v4-pro",
    });
    expect(config.gemini).toEqual({
      apiKey: undefined,
      apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-3.6-flash",
    });
    expect(config.timeoutMs).toBe(120_000);
    expect(config.log.debug).toBe(false);
    expect(config.log.filePath).toBe(resolve("logs", "worker-calls.jsonl"));
  });

  it("honors model, endpoint, timeout, and logging overrides", () => {
    const config = loadConfig({
      DEEPSEEK_API_KEY: "deep-key",
      DEEPSEEK_API_URL: "https://deep.example/v1/chat",
      DEEPSEEK_MODEL: "deep-custom",
      GEMINI_API_KEY: "gem-key",
      GEMINI_API_BASE_URL: "https://gem.example/v1beta/",
      GEMINI_MODEL: "gem-custom",
      WORKER_LOG_DEBUG: "true",
      WORKER_LOG_FILE: "custom.jsonl",
      WORKER_TIMEOUT_MS: "45000",
    });

    expect(config.deepseek.model).toBe("deep-custom");
    expect(config.deepseek.apiUrl).toBe("https://deep.example/v1/chat");
    expect(config.gemini.model).toBe("gem-custom");
    expect(config.gemini.apiBaseUrl).toBe("https://gem.example/v1beta");
    expect(config.timeoutMs).toBe(45_000);
    expect(config.log).toEqual({
      filePath: resolve("custom.jsonl"),
      debug: true,
    });
  });

  it("rejects invalid timeouts", () => {
    expect(() => loadConfig({ WORKER_TIMEOUT_MS: "nope" })).toThrow(
      "WORKER_TIMEOUT_MS",
    );
  });
});

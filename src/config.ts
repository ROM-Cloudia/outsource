import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ProviderError } from "./errors.js";
import type {
  GeminiControlPolicy,
  ResolvedGeminiControls,
  ThinkingLevel,
  WorkerInput,
} from "./types.js";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const THINKING_LEVELS = ["minimal", "low", "medium", "high"] as const;

export interface AppConfig {
  gemini: {
    apiKey: string | undefined;
    apiBaseUrl: string;
    model: string;
    policy: GeminiControlPolicy;
  };
  timeoutMs: number;
  log: {
    filePath: string;
    debug: boolean;
  };
}

type Environment = Record<string, string | undefined>;

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function parsePositiveInteger(
  variable: string,
  value: string | undefined,
  fallback: number,
): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${variable} must be a positive integer.`);
  }
  return parsed;
}

function parseThinkingLevel(
  variable: string,
  value: string | undefined,
  fallback: ThinkingLevel,
): ThinkingLevel {
  const normalized = optional(value)?.toLowerCase() ?? fallback;
  if (!THINKING_LEVELS.includes(normalized as ThinkingLevel)) {
    throw new Error(
      `${variable} must be one of: ${THINKING_LEVELS.join(", ")}.`,
    );
  }
  return normalized as ThinkingLevel;
}

function thinkingIndex(level: ThinkingLevel): number {
  return THINKING_LEVELS.indexOf(level);
}

function validatePolicy(policy: GeminiControlPolicy): GeminiControlPolicy {
  if (
    thinkingIndex(policy.defaultThinkingLevel) >
    thinkingIndex(policy.maxThinkingLevel)
  ) {
    throw new Error(
      "Gemini default thinking level cannot exceed the configured maximum.",
    );
  }
  if (policy.defaultMaxOutputTokens > policy.maxOutputTokens) {
    throw new Error(
      "Gemini default output-token limit cannot exceed the configured maximum.",
    );
  }
  return policy;
}

export function resolveGeminiControls(
  input: WorkerInput,
  policy: GeminiControlPolicy,
): ResolvedGeminiControls {
  const thinkingLevel = input.thinking_level ?? policy.defaultThinkingLevel;
  const maxOutputTokens =
    input.max_output_tokens ?? policy.defaultMaxOutputTokens;

  if (thinkingIndex(thinkingLevel) > thinkingIndex(policy.maxThinkingLevel)) {
    throw new ProviderError(
      "invalid_request",
      `thinking_level cannot exceed ${policy.maxThinkingLevel}.`,
      false,
    );
  }
  if (
    !Number.isInteger(maxOutputTokens) ||
    maxOutputTokens <= 0 ||
    maxOutputTokens > policy.maxOutputTokens
  ) {
    throw new ProviderError(
      "invalid_request",
      `max_output_tokens must be a positive integer no greater than ${policy.maxOutputTokens}.`,
      false,
    );
  }

  return { thinkingLevel, maxOutputTokens };
}

export function loadConfig(env: Environment = process.env): AppConfig {
  const policy = validatePolicy({
    defaultThinkingLevel: parseThinkingLevel(
      "GEMINI_DEFAULT_THINKING_LEVEL",
      env.GEMINI_DEFAULT_THINKING_LEVEL,
      "minimal",
    ),
    maxThinkingLevel: parseThinkingLevel(
      "GEMINI_MAX_THINKING_LEVEL",
      env.GEMINI_MAX_THINKING_LEVEL,
      "high",
    ),
    defaultMaxOutputTokens: parsePositiveInteger(
      "GEMINI_DEFAULT_MAX_OUTPUT_TOKENS",
      env.GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
      8192,
    ),
    maxOutputTokens: parsePositiveInteger(
      "GEMINI_MAX_OUTPUT_TOKENS",
      env.GEMINI_MAX_OUTPUT_TOKENS,
      32768,
    ),
  });

  return {
    gemini: {
      apiKey: optional(env.GEMINI_API_KEY),
      apiBaseUrl: withoutTrailingSlash(
        optional(env.GEMINI_API_BASE_URL) ??
          "https://generativelanguage.googleapis.com/v1beta",
      ),
      model: optional(env.GEMINI_MODEL) ?? "gemini-3.5-flash-lite",
      policy,
    },
    timeoutMs: parsePositiveInteger(
      "WORKER_TIMEOUT_MS",
      env.WORKER_TIMEOUT_MS,
      120_000,
    ),
    log: {
      filePath: resolve(
        projectRoot,
        optional(env.WORKER_LOG_FILE) ?? "logs/worker-calls.jsonl",
      ),
      debug: env.WORKER_LOG_DEBUG?.trim().toLowerCase() === "true",
    },
  };
}

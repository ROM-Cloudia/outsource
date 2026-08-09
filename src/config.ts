import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));

export interface AppConfig {
  deepseek: {
    apiKey: string | undefined;
    apiUrl: string;
    model: string;
  };
  gemini: {
    apiKey: string | undefined;
    apiBaseUrl: string;
    model: string;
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

function parseTimeout(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return 120_000;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("WORKER_TIMEOUT_MS must be a positive integer.");
  }
  return parsed;
}

export function loadConfig(env: Environment = process.env): AppConfig {
  return {
    deepseek: {
      apiKey: optional(env.DEEPSEEK_API_KEY),
      apiUrl:
        optional(env.DEEPSEEK_API_URL) ??
        "https://api.deepseek.com/chat/completions",
      model: optional(env.DEEPSEEK_MODEL) ?? "deepseek-v4-pro",
    },
    gemini: {
      apiKey: optional(env.GEMINI_API_KEY),
      apiBaseUrl: withoutTrailingSlash(
        optional(env.GEMINI_API_BASE_URL) ??
          "https://generativelanguage.googleapis.com/v1beta",
      ),
      model: optional(env.GEMINI_MODEL) ?? "gemini-3.6-flash",
    },
    timeoutMs: parseTimeout(env.WORKER_TIMEOUT_MS),
    log: {
      filePath: resolve(
        projectRoot,
        optional(env.WORKER_LOG_FILE) ?? "logs/worker-calls.jsonl",
      ),
      debug: env.WORKER_LOG_DEBUG?.trim().toLowerCase() === "true",
    },
  };
}

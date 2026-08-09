import { toSafeProviderError } from "../errors.js";
import type {
  LocalLogger,
  Provider,
  WorkerInput,
  WorkerName,
  WorkerService,
  WorkerToolName,
} from "../types.js";
import { buildUserPrompt } from "./prompts.js";

export interface CreateWorkerOptions {
  name: WorkerName;
  tool: WorkerToolName;
  systemPrompt: string;
  provider: Provider;
  logger: LocalLogger;
  now?: () => number;
}

function summarize(task: string): string {
  const normalized = task.replace(/\s+/g, " ").trim();
  return normalized.length <= 160
    ? normalized
    : `${normalized.slice(0, 157)}...`;
}

export function createWorker(options: CreateWorkerOptions): WorkerService {
  const now = options.now ?? Date.now;

  return {
    async run(input: WorkerInput) {
      const startedAt = now();
      try {
        const response = await options.provider.run({
          system: options.systemPrompt,
          user: buildUserPrompt(input),
        });
        const result = {
          ok: true as const,
          worker: options.name,
          result: response.result,
          model: response.model,
          ...(response.usage ? { usage: response.usage } : {}),
        };
        await options.logger.log({
          timestamp: new Date().toISOString(),
          tool: options.tool,
          worker: options.name,
          model: response.model,
          taskSummary: summarize(input.task),
          durationMs: Math.max(0, now() - startedAt),
          success: true,
          ...(response.usage ? { usage: response.usage } : {}),
          input,
        });
        return result;
      } catch (unknownError) {
        const error = toSafeProviderError(unknownError);
        const result = {
          ok: false as const,
          worker: options.name,
          model: options.provider.model,
          error: {
            code: error.code,
            message: error.message,
            retryable: error.retryable,
          },
        };
        await options.logger.log({
          timestamp: new Date().toISOString(),
          tool: options.tool,
          worker: options.name,
          model: options.provider.model,
          taskSummary: summarize(input.task),
          durationMs: Math.max(0, now() - startedAt),
          success: false,
          errorCode: error.code,
          input,
        });
        return result;
      }
    },
  };
}

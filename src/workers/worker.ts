import { randomUUID } from "node:crypto";

import { resolveGeminiControls } from "../config.js";
import { toSafeProviderError } from "../errors.js";
import type {
  GeminiControlPolicy,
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
  policy: GeminiControlPolicy;
  now?: () => number;
  createCallId?: () => string;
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
      const callId = (options.createCallId ?? randomUUID)();
      const startedAt = now();
      try {
        const controls = resolveGeminiControls(input, options.policy);
        const response = await options.provider.run({
          system: options.systemPrompt,
          user: buildUserPrompt(input),
          controls,
        });
        const result = {
          ok: true as const,
          call_id: callId,
          worker: options.name,
          result: response.result,
          model: response.model,
          ...(response.usage ? { usage: response.usage } : {}),
        };
        await options.logger.log({
          timestamp: new Date().toISOString(),
          callId,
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
          call_id: callId,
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
          callId,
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

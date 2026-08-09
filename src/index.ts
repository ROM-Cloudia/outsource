#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config as loadDotEnv } from "dotenv";

loadDotEnv({ path: new URL("../.env", import.meta.url), quiet: true });

import { loadConfig } from "./config.js";
import { JsonlLogger } from "./logger.js";
import { DeepSeekProvider } from "./providers/deepseek.js";
import { GeminiProvider } from "./providers/gemini.js";
import { createMcpServer } from "./server.js";
import {
  DEEPSEEK_SYSTEM_PROMPT,
  GEMINI_SYSTEM_PROMPT,
} from "./workers/prompts.js";
import { createWorker } from "./workers/worker.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = new JsonlLogger({
    ...config.log,
    secrets: [config.deepseek.apiKey, config.gemini.apiKey],
  });
  const deepseekProvider = new DeepSeekProvider({
    ...config.deepseek,
    timeoutMs: config.timeoutMs,
  });
  const geminiProvider = new GeminiProvider({
    ...config.gemini,
    timeoutMs: config.timeoutMs,
  });
  const server = createMcpServer({
    deepseek: createWorker({
      name: "deepseek",
      tool: "deepseek_worker",
      systemPrompt: DEEPSEEK_SYSTEM_PROMPT,
      provider: deepseekProvider,
      logger,
    }),
    gemini: createWorker({
      name: "gemini",
      tool: "gemini_worker",
      systemPrompt: GEMINI_SYSTEM_PROMPT,
      provider: geminiProvider,
      logger,
    }),
  });

  await server.connect(new StdioServerTransport());
}

main().catch(() => {
  process.stderr.write("llm-workers-mcp: failed to start\n");
  process.exitCode = 1;
});

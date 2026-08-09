#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config as loadDotEnv } from "dotenv";

loadDotEnv({ path: new URL("../.env", import.meta.url), quiet: true });

import { loadConfig } from "./config.js";
import { JsonlLogger } from "./logger.js";
import { GeminiProvider } from "./providers/gemini.js";
import { createMcpServer } from "./server.js";
import { GEMINI_SYSTEM_PROMPT } from "./workers/prompts.js";
import { createWorker } from "./workers/worker.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = new JsonlLogger({
    ...config.log,
    secrets: [config.gemini.apiKey],
  });
  const geminiProvider = new GeminiProvider({
    apiKey: config.gemini.apiKey,
    apiBaseUrl: config.gemini.apiBaseUrl,
    model: config.gemini.model,
    timeoutMs: config.timeoutMs,
  });
  const server = createMcpServer({
    gemini: createWorker({
      name: "gemini",
      tool: "gemini_worker",
      systemPrompt: GEMINI_SYSTEM_PROMPT,
      provider: geminiProvider,
      logger,
      policy: config.gemini.policy,
    }),
  });

  await server.connect(new StdioServerTransport());
}

main().catch(() => {
  process.stderr.write("gemini-agent: failed to start\n");
  process.exitCode = 1;
});

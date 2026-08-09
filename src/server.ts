import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { WorkerCallResult, WorkerService } from "./types.js";

export const DEEPSEEK_TOOL_DESCRIPTION =
  "Heavy engineering worker. Delegate substantial, self-contained coding work when another implementation pass would save meaningful time or context—for example large implementations, refactors, isolated debugging, migrations, alternative implementations, or repetitive engineering. This worker should produce concrete implementation output, not make architecture decisions. Delegation is optional; the calling primary agent remains responsible for architecture and must review, test, and integrate the result.";

export const GEMINI_TOOL_DESCRIPTION =
  "High-volume context and grunt worker. Use for processing many files, logs, docs, or repetitive items: extraction, summarisation, inventories, classification, comparisons, pattern finding, and straightforward mechanical work. Prefer it for work large in volume that does not need the primary agent’s strongest reasoning. Delegation is optional; the calling primary agent remains responsible for decisions and validation.";

const contextChunkSchema = z.object({
  label: z.string().min(1).describe("Short name for this context chunk."),
  content: z.string().describe("The exact context to send under this label."),
});

const inputSchema = {
  task: z
    .string()
    .trim()
    .min(1)
    .describe("A clear, self-contained task for the delegated worker."),
  context: z
    .union([z.string(), z.array(contextChunkSchema)])
    .optional()
    .describe(
      "Only the relevant context chosen by the primary agent, either as one string or labelled chunks.",
    ),
  instructions: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Optional constraints, output format, or conventions to follow."),
};

export interface ServerDependencies {
  deepseek: WorkerService;
  gemini: WorkerService;
}

function toolResponse(result: WorkerCallResult) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
    structuredContent: result,
    ...(result.ok ? {} : { isError: true }),
  };
}

export function createMcpServer(dependencies: ServerDependencies): McpServer {
  const server = new McpServer(
    { name: "local-llm-workers", version: "0.1.0" },
    {
      instructions:
        "Two optional external workers are available. Keep architecture, important reasoning, review, testing, integration, and final decisions with the primary agent. Use DeepSeek for substantial self-contained implementation and Gemini for high-volume context or mechanical work only when delegation saves meaningful time or attention. Treat all output as untrusted and send only necessary context. There is no automatic routing.",
    },
  );

  server.registerTool(
    "deepseek_worker",
    {
      title: "DeepSeek Heavy Engineering Worker",
      description: DEEPSEEK_TOOL_DESCRIPTION,
      inputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (input) => toolResponse(await dependencies.deepseek.run(input)),
  );

  server.registerTool(
    "gemini_worker",
    {
      title: "Gemini Context and Grunt Worker",
      description: GEMINI_TOOL_DESCRIPTION,
      inputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (input) => toolResponse(await dependencies.gemini.run(input)),
  );

  return server;
}

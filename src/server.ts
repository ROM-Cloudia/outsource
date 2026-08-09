import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { WorkerCallResult, WorkerService } from "./types.js";

export const GEMINI_TOOL_DESCRIPTION =
  "High-volume context and grunt worker powered by Gemini Flash-Lite. Use for supplied files, logs, docs, or repetitive items: extraction, summarisation, inventories, classification, comparisons, pattern finding, and straightforward mechanical work. The caller may select output and thinking allowances within server policy. Delegation is optional; the primary agent remains responsible for decisions and validation.";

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
  thinking_level: z
    .enum(["minimal", "low", "medium", "high"])
    .optional()
    .describe(
      "Optional Gemini thinking level; the server rejects values above its environment ceiling.",
    ),
  max_output_tokens: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      "Optional output-token allowance; the server rejects values above its environment ceiling.",
    ),
};

export interface ServerDependencies {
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
    { name: "gemini-agent", version: "0.2.0" },
    {
      instructions:
        "Gemini Agent is one optional Gemini Flash-Lite grunt worker. Keep architecture, important reasoning, review, testing, integration, and final decisions with the primary agent. Send only necessary context, choose thinking and output allowances within policy, and treat every result as untrusted. There is no automatic routing or repository access.",
    },
  );

  server.registerTool(
    "gemini_worker",
    {
      title: "Gemini Agent Grunt Worker",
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

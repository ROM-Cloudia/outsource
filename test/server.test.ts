import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createMcpServer } from "../src/server.js";
import type { WorkerService } from "../src/types.js";

const openClients: Client[] = [];

afterEach(async () => {
  await Promise.all(openClients.splice(0).map((client) => client.close()));
});

async function connect(gemini: WorkerService) {
  const server = createMcpServer({ gemini });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  openClients.push(client);
  return { client, server };
}

function successWorker(): WorkerService {
  return {
    run: vi.fn().mockResolvedValue({
      ok: true,
      call_id: "11111111-1111-4111-8111-111111111111",
      worker: "gemini",
      result: "gemini result",
      model: "gemini-3.5-flash-lite-001",
      usage: {
        input_tokens: 5,
        output_tokens: 2,
        thinking_tokens: 1,
        total_tokens: 8,
      },
    }),
  };
}

describe("MCP server", () => {
  it("registers exactly one read-only Gemini worker", async () => {
    const { client } = await connect(successWorker());

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["gemini_worker"]);
    expect(tools[0]?.description).toContain("High-volume context");
    expect(tools[0]?.description).toContain("decisions and validation");
    expect(tools[0]?.inputSchema.required).toEqual(["task"]);
    expect(tools[0]?.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    });
  });

  it("passes caller controls to Gemini and returns structured content", async () => {
    const gemini = successWorker();
    const { client } = await connect(gemini);
    const args = {
      task: "Inventory APIs",
      context: [{ label: "Routes", content: "three supplied files" }],
      instructions: "Return a table",
      thinking_level: "medium",
      max_output_tokens: 2048,
    };

    const result = await client.callTool({
      name: "gemini_worker",
      arguments: args,
    });

    expect(gemini.run).toHaveBeenCalledWith(args);
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      ok: true,
      call_id: "11111111-1111-4111-8111-111111111111",
      worker: "gemini",
      result: "gemini result",
    });
  });

  it("returns Gemini failures as tool errors without disconnecting", async () => {
    const gemini: WorkerService = {
      run: vi.fn().mockResolvedValue({
        ok: false,
        call_id: "22222222-2222-4222-8222-222222222222",
        worker: "gemini",
        model: "gemini-3.5-flash-lite",
        error: {
          code: "rate_limited",
          message: "Gemini rate limit reached.",
          retryable: true,
        },
      }),
    };
    const { client } = await connect(gemini);

    const failed = await client.callTool({
      name: "gemini_worker",
      arguments: { task: "Inventory APIs" },
    });
    const toolsAfterFailure = await client.listTools();

    expect(failed.isError).toBe(true);
    expect(failed.structuredContent).toMatchObject({
      ok: false,
      call_id: "22222222-2222-4222-8222-222222222222",
      error: { code: "rate_limited", retryable: true },
    });
    expect(toolsAfterFailure.tools).toHaveLength(1);
  });
});

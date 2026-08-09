import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createMcpServer } from "../src/server.js";
import type { WorkerService } from "../src/types.js";

const openClients: Client[] = [];

afterEach(async () => {
  await Promise.all(openClients.splice(0).map((client) => client.close()));
});

async function connect(deepseek: WorkerService, gemini: WorkerService) {
  const server = createMcpServer({ deepseek, gemini });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  openClients.push(client);
  return { client, server };
}

function successWorker(name: "deepseek" | "gemini"): WorkerService {
  return {
    run: vi.fn().mockResolvedValue({
      ok: true,
      worker: name,
      result: `${name} result`,
      model: `${name}-model`,
      usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 },
    }),
  };
}

describe("MCP server", () => {
  it("registers exactly the two optional worker tools with decision-useful descriptions", async () => {
    const { client } = await connect(
      successWorker("deepseek"),
      successWorker("gemini"),
    );

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "deepseek_worker",
      "gemini_worker",
    ]);
    expect(tools[0]?.description).toContain("substantial, self-contained");
    expect(tools[0]?.description).toContain("review, test, and integrate");
    expect(tools[1]?.description).toContain("High-volume context");
    expect(tools[1]?.description).toContain("decisions and validation");
    expect(tools[0]?.inputSchema.required).toEqual(["task"]);
  });

  it("passes only explicit input to DeepSeek and returns structured content", async () => {
    const deepseek = successWorker("deepseek");
    const { client } = await connect(deepseek, successWorker("gemini"));
    const args = {
      task: "Implement handlers",
      context: [{ label: "Pattern", content: "users.ts" }],
      instructions: "Return code",
    };

    const result = await client.callTool({
      name: "deepseek_worker",
      arguments: args,
    });

    expect(deepseek.run).toHaveBeenCalledWith(args);
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      ok: true,
      worker: "deepseek",
      result: "deepseek result",
    });
  });

  it("dispatches Gemini input to Gemini only", async () => {
    const deepseek = successWorker("deepseek");
    const gemini = successWorker("gemini");
    const { client } = await connect(deepseek, gemini);
    const args = { task: "Inventory APIs", context: "three supplied files" };

    const result = await client.callTool({
      name: "gemini_worker",
      arguments: args,
    });

    expect(gemini.run).toHaveBeenCalledWith(args);
    expect(deepseek.run).not.toHaveBeenCalled();
    expect(result.structuredContent).toMatchObject({
      ok: true,
      worker: "gemini",
      result: "gemini result",
    });
  });

  it("returns worker failures as tool errors without disconnecting", async () => {
    const deepseek: WorkerService = {
      run: vi.fn().mockResolvedValue({
        ok: false,
        worker: "deepseek",
        model: "deep-model",
        error: {
          code: "rate_limited",
          message: "DeepSeek rate limit reached.",
          retryable: true,
        },
      }),
    };
    const { client } = await connect(deepseek, successWorker("gemini"));

    const failed = await client.callTool({
      name: "deepseek_worker",
      arguments: { task: "Implement handlers" },
    });
    const toolsAfterFailure = await client.listTools();

    expect(failed.isError).toBe(true);
    expect(failed.structuredContent).toMatchObject({
      ok: false,
      error: { code: "rate_limited", retryable: true },
    });
    expect(toolsAfterFailure.tools).toHaveLength(2);
  });
});

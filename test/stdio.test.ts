import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";

describe("compiled stdio entry point", () => {
  it("starts from an unrelated directory and exposes exactly two tools", async () => {
    const cwd = await mkdtemp(resolve(tmpdir(), "llm-workers-stdio-"));
    const client = new Client({ name: "stdio-test", version: "1.0.0" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [resolve("dist/index.js")],
      cwd,
      stderr: "pipe",
    });

    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(tools.map(({ name }) => name)).toEqual([
        "deepseek_worker",
        "gemini_worker",
      ]);
      expect(client.getInstructions()).toContain(
        "There is no automatic routing",
      );
    } finally {
      await client.close();
    }
  });
});

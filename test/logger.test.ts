import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { JsonlLogger } from "../src/logger.js";

const baseEvent = {
  timestamp: "2026-08-10T10:00:00.000Z",
  callId: "11111111-1111-4111-8111-111111111111",
  tool: "gemini_worker" as const,
  worker: "gemini" as const,
  model: "gemini-3.5-flash-lite",
  taskSummary: "Implement module with api-secret-value",
  durationMs: 12,
  success: true,
  usage: {
    input_tokens: 10,
    output_tokens: 3,
    thinking_tokens: 5,
    total_tokens: 18,
  },
  input: {
    task: "Implement module with api-secret-value",
    context: "source contains gem-secret-value",
    instructions: "be exact",
  },
};

describe("JsonlLogger", () => {
  it("logs safe metadata by default and redacts configured secrets", async () => {
    const directory = await mkdtemp(join(tmpdir(), "worker-log-"));
    const filePath = join(directory, "calls.jsonl");
    const logger = new JsonlLogger({
      filePath,
      debug: false,
      secrets: ["api-secret-value", "gem-secret-value"],
    });

    await logger.log(baseEvent);
    const content = await readFile(filePath, "utf8");
    const event = JSON.parse(content.trim()) as Record<string, unknown>;

    expect(content).not.toContain("api-secret-value");
    expect(content).not.toContain("gem-secret-value");
    expect(event.taskSummary).toBe("Implement module with [REDACTED]");
    expect(event.callId).toBe("11111111-1111-4111-8111-111111111111");
    expect(event.usage).toEqual({
      input_tokens: 10,
      output_tokens: 3,
      thinking_tokens: 5,
      total_tokens: 18,
    });
    expect(event).not.toHaveProperty("input");
  });

  it("includes caller input only in debug mode while still redacting secrets", async () => {
    const directory = await mkdtemp(join(tmpdir(), "worker-debug-log-"));
    const filePath = join(directory, "calls.jsonl");
    const logger = new JsonlLogger({
      filePath,
      debug: true,
      secrets: ["api-secret-value", "gem-secret-value"],
    });

    await logger.log(baseEvent);
    const content = await readFile(filePath, "utf8");
    const event = JSON.parse(content.trim()) as Record<string, unknown>;

    expect(content).not.toContain("api-secret-value");
    expect(content).not.toContain("gem-secret-value");
    expect(event.input).toEqual({
      task: "Implement module with [REDACTED]",
      context: "source contains [REDACTED]",
      instructions: "be exact",
    });
  });

  it("does not fail the caller when the log path is unwritable", async () => {
    const directory = await mkdtemp(join(tmpdir(), "worker-bad-log-"));
    const blocker = join(directory, "not-a-directory");
    await writeFile(blocker, "file", "utf8");
    const stderr = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);
    const logger = new JsonlLogger({
      filePath: join(blocker, "calls.jsonl"),
      debug: false,
    });

    await expect(logger.log(baseEvent)).resolves.toBeUndefined();
    expect(stderr).toHaveBeenCalledWith(
      "llm-workers-mcp: unable to write local call log\n",
    );
    stderr.mockRestore();
  });
});

import { access, readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const removedProvider = ["deep", "seek"].join("");

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(new URL(`${directory}/`, import.meta.url), {
    recursive: true,
    withFileTypes: true,
  });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`);
}

describe("public repository content", () => {
  it("contains no removed-provider references in current runtime or public docs", async () => {
    const files = [
      ...(await sourceFiles("../src")),
      ...(await sourceFiles("../test")).filter(
        (path) => !path.endsWith("repository.test.ts"),
      ),
      `${projectRoot}/README.md`,
      `${projectRoot}/AGENTS.md`,
      `${projectRoot}/CLAUDE.md`,
      `${projectRoot}/.env.example`,
      `${projectRoot}/package.json`,
    ];

    for (const file of files) {
      const content = await readFile(file, "utf8");
      expect(content.toLowerCase(), file).not.toContain(removedProvider);
    }
  });

  it("has a complete Outsource front page and license", async () => {
    const readme = await readFile(`${projectRoot}/README.md`, "utf8");
    const requiredCopy = [
      "# Outsource",
      "gemini_worker",
      "readOnlyHint",
      "GEMINI_DEFAULT_THINKING_LEVEL",
      "GEMINI_MAX_THINKING_LEVEL",
      "GEMINI_DEFAULT_MAX_OUTPUT_TOKENS",
      "GEMINI_MAX_OUTPUT_TOKENS",
      "call_id",
      "Codex",
      "Claude Code",
      "Privacy",
      "MIT",
    ];
    for (const text of requiredCopy) expect(readme).toContain(text);

    const license = await readFile(`${projectRoot}/LICENSE`, "utf8");
    expect(license).toContain("MIT License");
    expect(license).toContain("Copyright (c) 2026 Outsource contributors");
  });

  it("removes the obsolete two-worker design documents", async () => {
    await expect(
      access(
        `${projectRoot}/docs/superpowers/specs/2026-08-10-llm-workers-mcp-design.md`,
      ),
    ).rejects.toThrow();
    await expect(
      access(
        `${projectRoot}/docs/superpowers/plans/2026-08-10-llm-workers-mcp.md`,
      ),
    ).rejects.toThrow();
  });
});

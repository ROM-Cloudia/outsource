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

  it("has a complete Gemini Agent front page and license", async () => {
    const readme = await readFile(`${projectRoot}/README.md`, "utf8");
    const requiredCopy = [
      "# Gemini Agent",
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
    expect(readme).toContain("github.com/ROM-Cloudia/gemini-agent");
    expect(readme).not.toContain(["Out", "source"].join(""));

    const license = await readFile(`${projectRoot}/LICENSE`, "utf8");
    expect(license).toContain("MIT License");
    expect(license).toContain("Copyright (c) 2026 Gemini Agent contributors");
  });

  it("is configured for the public GitHub Packages npm registry", async () => {
    const packageJson = JSON.parse(
      await readFile(`${projectRoot}/package.json`, "utf8"),
    ) as Record<string, unknown>;
    expect(packageJson).toMatchObject({
      name: "@rom-cloudia/gemini-agent",
      version: "0.2.0",
      private: false,
      bin: { "gemini-agent": "dist/index.js" },
      repository: {
        type: "git",
        url: "git+https://github.com/ROM-Cloudia/gemini-agent.git",
      },
      publishConfig: {
        registry: "https://npm.pkg.github.com",
        access: "public",
      },
    });

    const workflow = await readFile(
      `${projectRoot}/.github/workflows/publish-package.yml`,
      "utf8",
    );
    expect(workflow).toContain("release:");
    expect(workflow).toContain("types: [published]");
    expect(workflow).toContain("packages: write");
    expect(workflow).toContain("registry-url: https://npm.pkg.github.com");
    expect(workflow).toContain("npm publish --access public");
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

  it("does not leave deleted providers in production output", async () => {
    const deletedProvider = ["deep", "seek"].join("");
    await expect(
      access(`${projectRoot}/dist/providers/${deletedProvider}.js`),
    ).rejects.toThrow();
  });
});

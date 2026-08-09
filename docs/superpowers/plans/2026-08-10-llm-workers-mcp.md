# Local LLM Workers MCP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a production-sensible local stdio MCP server exposing optional DeepSeek engineering and Gemini context workers.

**Architecture:** A thin MCP registration layer calls two worker services. Each service composes a role-specific prompt, invokes its own direct HTTP provider adapter, records a safe JSONL event, and returns a shared structured result or sanitized error.

**Tech Stack:** Node.js 20+, TypeScript, official MCP TypeScript SDK, Zod, native fetch, dotenv, Vitest, Prettier.

## Global Constraints

- Register exactly `deepseek_worker` and `gemini_worker`; never route automatically.
- Send only caller-supplied task, context, and instructions to providers.
- Do not expose filesystem, shell, repository, environment, secrets, or worker-to-worker tools.
- Never make paid API requests in tests.
- Safe/minimal JSONL logging is the default; verbose prompt logging is opt-in.

---

### Task 1: Configuration, provider contracts, and DeepSeek adapter

**Files:** `src/types.ts`, `src/config.ts`, `src/errors.ts`, `src/providers/types.ts`, `src/providers/deepseek.ts`, `test/config.test.ts`, `test/providers.test.ts`

**Interfaces:** `loadConfig(env) -> AppConfig`; `DeepSeekProvider.run(prompt) -> ProviderResult`.

- [x] Write failing tests for missing keys, overrides, DeepSeek success/usage, HTTP errors, network errors, malformed responses, and timeouts.
- [x] Run the focused tests and confirm they fail because implementation modules do not exist.
- [x] Implement the smallest strict types, configuration loader, sanitized error model, and DeepSeek adapter that satisfy them.
- [x] Run focused tests and confirm they pass.

### Task 2: Gemini adapter, worker prompts, and safe logger

**Files:** `src/providers/gemini.ts`, `src/workers/prompts.ts`, `src/workers/worker.ts`, `src/logger.ts`, `test/providers.test.ts`, `test/workers.test.ts`, `test/logger.test.ts`

**Interfaces:** `GeminiProvider.run(prompt) -> ProviderResult`; `createWorker(options).run(input) -> WorkerCallResult`; `JsonlLogger.log(event) -> Promise<void>`.

- [x] Write failing tests for Gemini success/usage and malformed/provider failures, labelled context composition, worker success/failure results, safe default logging, and debug logging.
- [x] Run the focused tests and confirm expected missing-behavior failures.
- [x] Implement the Gemini adapter, role prompts, worker coordinator, and best-effort JSONL logger.
- [x] Run focused tests and confirm they pass.

### Task 3: MCP server, executable, documentation, and acceptance verification

**Files:** `src/server.ts`, `src/index.ts`, `test/server.test.ts`, `README.md`, `.env.example`, `.gitignore`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `tsconfig.json`

**Interfaces:** `createMcpServer(dependencies?) -> McpServer`; executable `dist/index.js` over stdio.

- [x] Write failing in-memory MCP tests for exact tool registration, descriptions, schema acceptance, successful calls, and non-crashing errors.
- [x] Run the focused tests and confirm the MCP implementation is missing.
- [x] Implement registration and stdio startup, keeping stdout reserved for MCP traffic.
- [x] Write client setup, security, logging, usage, testing, and reusable primary-agent guidance.
- [x] Run formatting check, typecheck, all tests, build, and a package audit; inspect the final file list and requirement coverage.

# Outsource Gemini Worker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the two-provider MCP server with a public-ready Gemini Flash-Lite grunt worker whose per-call output and thinking choices are bounded by environment policy and whose calls are traceable in JSONL.

**Architecture:** Keep the existing stdio MCP process and narrow provider/worker/logger boundaries, but remove every DeepSeek path. Resolve caller controls in the worker against immutable startup policy, send only resolved Gemini controls to the provider, and generate one call ID shared by the tool result and append-only log record.

**Tech Stack:** Node.js 20+, TypeScript 5.9, MCP TypeScript SDK, Zod 4, Vitest 4, Gemini GenerateContent REST API, JSONL, Git/GitHub.

## Global Constraints

- Expose exactly one MCP tool named `gemini_worker`.
- Keep `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: false`, and `openWorldHint: true`.
- Default to `gemini-3.5-flash-lite`.
- Allow callers to choose `minimal|low|medium|high` thinking and a positive output-token count only within environment ceilings.
- Return and log a UUID call ID on success and failure.
- Record input, output, thinking, and total tokens when Gemini supplies them.
- Remove DeepSeek from current code, tests, examples, configuration, and documentation without reading or rewriting the ignored `.env` credential file.
- Preserve the existing local directory and MCP registration path so installed clients continue to start `dist/index.js`.
- Create or modify only the public GitHub repository named `outsource`; do not touch any other remote repository.

---

### Task 1: Define Gemini policy and caller-control contracts

**Files:**

- Modify: `src/types.ts`
- Modify: `src/config.ts`
- Modify: `src/errors.ts`
- Test: `test/config.test.ts`

**Interfaces:**

- Produces: `ThinkingLevel = "minimal" | "low" | "medium" | "high"`.
- Produces: `WorkerInput.thinking_level?: ThinkingLevel` and `WorkerInput.max_output_tokens?: number`.
- Produces: `GeminiControlPolicy` with default and maximum thinking/output fields.
- Produces: `resolveGeminiControls(input, policy)` returning concrete `thinkingLevel` and `maxOutputTokens` or throwing `ProviderError("invalid_request", ..., false)`.

- [ ] **Step 1: Replace configuration tests with failing Gemini-only policy tests**

Add assertions that `loadConfig({})` returns model `gemini-3.5-flash-lite`, default thinking `minimal`, maximum thinking `high`, default output `8192`, and maximum output `32768`. Add table tests rejecting non-enum thinking levels, non-positive/non-integer token values, and defaults above ceilings. Add tests for `resolveGeminiControls` accepting an in-policy override and rejecting an over-ceiling override.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npx vitest run test/config.test.ts`

Expected: failures showing the new Gemini policy fields and resolver are absent and the old DeepSeek configuration remains.

- [ ] **Step 3: Implement the minimal contracts and parser**

Use this shape in `src/types.ts`:

```ts
export type ThinkingLevel = "minimal" | "low" | "medium" | "high";

export interface WorkerInput {
  task: string;
  context?: string | ContextChunk[] | undefined;
  instructions?: string | undefined;
  thinking_level?: ThinkingLevel | undefined;
  max_output_tokens?: number | undefined;
}

export interface GeminiControlPolicy {
  defaultThinkingLevel: ThinkingLevel;
  maxThinkingLevel: ThinkingLevel;
  defaultMaxOutputTokens: number;
  maxOutputTokens: number;
}

export interface ResolvedGeminiControls {
  thinkingLevel: ThinkingLevel;
  maxOutputTokens: number;
}
```

Add `invalid_request` to `ProviderErrorCode`. Parse the four environment variables named in the design, validate default-versus-ceiling relationships at startup, and export a resolver that compares thinking levels using the explicit order `minimal`, `low`, `medium`, `high`.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/config.test.ts`

Expected: all configuration and policy tests pass.

- [ ] **Step 5: Commit the policy contract**

```powershell
git add -- src/types.ts src/config.ts src/errors.ts test/config.test.ts
git commit -m "feat: add bounded Gemini call controls"
```

### Task 2: Send resolved controls and capture thinking usage

**Files:**

- Modify: `src/providers/gemini.ts`
- Delete: `src/providers/deepseek.ts`
- Modify: `test/providers.test.ts`

**Interfaces:**

- Consumes: `ProviderPrompt` carrying concrete `ResolvedGeminiControls`.
- Produces: Gemini request `generationConfig.maxOutputTokens` and `generationConfig.thinkingConfig.thinkingLevel`.
- Produces: `TokenUsage.thinking_tokens` from `usageMetadata.thoughtsTokenCount`.

- [ ] **Step 1: Write failing provider tests**

Delete DeepSeek provider cases. Change the Gemini fixture model to `gemini-3.5-flash-lite`, pass concrete controls, and require this request fragment:

```ts
generationConfig: {
  maxOutputTokens: 4096,
  thinkingConfig: { thinkingLevel: "low" },
}
```

Add `thoughtsTokenCount: 31` and assert normalized `thinking_tokens: 31` alongside input, output, and total counts.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npx vitest run test/providers.test.ts`

Expected: request-payload and thinking-token assertions fail because the provider does not yet handle either field.

- [ ] **Step 3: Implement the minimal Gemini provider changes**

Extend `ProviderPrompt` with `controls: ResolvedGeminiControls`, place the resolved values under `generationConfig`, and add:

```ts
const thinking_tokens = numeric(value.thoughtsTokenCount);
```

Include it in usage-presence detection and returned usage. Delete `src/providers/deepseek.ts`.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/providers.test.ts`

Expected: all Gemini provider tests pass and no DeepSeek suite remains.

- [ ] **Step 5: Commit provider behavior**

```powershell
git add -- src/providers/gemini.ts src/providers/deepseek.ts test/providers.test.ts src/types.ts
git commit -m "feat: control Gemini output and thinking"
```

### Task 3: Correlate every call with JSONL tracking

**Files:**

- Modify: `src/workers/worker.ts`
- Modify: `src/types.ts`
- Modify: `src/logger.ts`
- Modify: `test/workers.test.ts`
- Modify: `test/logger.test.ts`

**Interfaces:**

- Consumes: `GeminiControlPolicy` and optional `createCallId?: () => string` in `CreateWorkerOptions`.
- Produces: `call_id` on both variants of `WorkerCallResult`.
- Produces: `LogEvent.callId` matching the returned call ID.

- [ ] **Step 1: Write failing worker and logger tests**

Use a deterministic call ID `11111111-1111-4111-8111-111111111111`. Assert that the worker resolves caller controls before provider invocation, passes them through `ProviderPrompt`, and returns/logs the same call ID on success and failure. Update the logger fixture to require `callId` and all four usage counters in serialized JSONL.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/workers.test.ts test/logger.test.ts`

Expected: failures for absent policy resolution, absent call IDs, and absent thinking-token fields.

- [ ] **Step 3: Implement call correlation and policy resolution**

Generate the ID before entering the worker `try` block:

```ts
const callId = (options.createCallId ?? randomUUID)();
```

Resolve controls before calling the provider. Add `call_id: callId` to success/error results and `callId` to success/error log events. Keep logger errors non-fatal and retain exact-secret redaction.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/workers.test.ts test/logger.test.ts`

Expected: all worker and logger tests pass.

- [ ] **Step 5: Commit call tracking**

```powershell
git add -- src/workers/worker.ts src/types.ts src/logger.ts test/workers.test.ts test/logger.test.ts
git commit -m "feat: track Gemini calls and thinking usage"
```

### Task 4: Reduce MCP and runtime composition to one read-only Gemini tool

**Files:**

- Modify: `src/server.ts`
- Modify: `src/index.ts`
- Modify: `src/workers/prompts.ts`
- Modify: `test/server.test.ts`
- Modify: `test/stdio.test.ts`

**Interfaces:**

- Consumes: a single `gemini: WorkerService` dependency.
- Produces: exactly one tool definition named `gemini_worker` with validated optional controls.

- [ ] **Step 1: Write failing single-tool discovery tests**

Require the tool list to equal `["gemini_worker"]`, inspect annotations and assert `readOnlyHint === true`, call it with `thinking_level: "medium"` and `max_output_tokens: 2048`, and confirm exact dispatch input. Update stdio expectations to one tool and `outsource` instructions.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/server.test.ts test/stdio.test.ts`

Expected: discovery still returns DeepSeek and Gemini, so exact-list and single-dependency expectations fail.

- [ ] **Step 3: Remove DeepSeek runtime composition**

Delete the DeepSeek tool, description, dependency, provider construction, and system prompt. Extend the Gemini Zod input schema with:

```ts
thinking_level: z.enum(["minimal", "low", "medium", "high"]).optional(),
max_output_tokens: z.number().int().positive().optional(),
```

Keep the requested annotations unchanged and pass `config.gemini.policy` to `createWorker`.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm run build && npx vitest run test/server.test.ts test/stdio.test.ts`

Expected: both suites pass and the compiled entry point exposes only `gemini_worker`.

- [ ] **Step 5: Commit the Gemini-only MCP surface**

```powershell
git add -- src/server.ts src/index.ts src/workers/prompts.ts test/server.test.ts test/stdio.test.ts
git commit -m "refactor: expose only the Gemini worker"
```

### Task 5: Rebrand and publish a polished repository front page

**Files:**

- Modify: `README.md`
- Modify: `AGENTS.md`
- Modify: `CLAUDE.md`
- Modify: `.env.example`
- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `LICENSE`
- Delete: `docs/superpowers/specs/2026-08-10-llm-workers-mcp-design.md`
- Delete: `docs/superpowers/plans/2026-08-10-llm-workers-mcp.md`
- Retain: `docs/superpowers/specs/2026-08-10-outsource-gemini-worker-design.md`
- Retain: `docs/superpowers/plans/2026-08-10-outsource-gemini-worker.md`

**Interfaces:**

- Produces: public project identity `outsource` and package identity `outsource-mcp`.
- Produces: copy-paste Codex and Claude Code setup instructions that still target the existing absolute `dist/index.js` path.

- [ ] **Step 1: Add a failing repository-content test**

Create `test/repository.test.ts` that scans tracked current source/config/test/docs files (excluding `.git`, `node_modules`, `dist`, logs, and ignored `.env`) and requires zero case-insensitive occurrences of the removed provider name. Assert the README contains `# Outsource`, `gemini_worker`, `readOnlyHint`, all four control variables, `call_id`, Codex setup, Claude Code setup, privacy guidance, and an MIT license reference. Create `LICENSE` with the standard MIT terms and `Copyright (c) 2026 Outsource contributors`.

- [ ] **Step 2: Run the repository test and verify RED**

Run: `npx vitest run test/repository.test.ts`

Expected: numerous stale two-provider references and the old title make the test fail.

- [ ] **Step 3: Rewrite current documentation and metadata**

Make the README front page follow this order:

1. `# Outsource` and a one-line pitch;
2. trust-boundary architecture diagram;
3. “Why” and “What it does” sections;
4. quick start;
5. Codex and Claude Code connection commands;
6. tool input/output examples including per-call controls and `call_id`;
7. environment defaults and ceilings table;
8. JSONL tracking example with four token counters;
9. privacy/cost/trust notes;
10. development and verification commands.

Remove stale provider material from `AGENTS.md`, `CLAUDE.md`, `.env.example`, package metadata, and historical two-worker docs. Regenerate lockfile metadata with `npm install --package-lock-only`.

- [ ] **Step 4: Run the repository test and verify GREEN**

Run: `npx vitest run test/repository.test.ts`

Expected: the repository content test passes with no stale provider references.

- [ ] **Step 5: Commit branding and front page**

```powershell
git add -A
git commit -m "docs: launch Outsource Gemini worker"
```

### Task 6: Verify, publish, and audit the public repository

**Files:**

- Verify all tracked project files.
- Do not modify any other local or remote repository.

**Interfaces:**

- Produces: clean verified `main` branch.
- Produces: one new public GitHub repository named `outsource` containing the verified commit.

- [ ] **Step 1: Run the complete local verification gate**

Run: `npm run check`

Expected: formatting passes; both TypeScript projects type-check; every Vitest file passes; production build exits zero.

- [ ] **Step 2: Audit requirements directly**

Run targeted searches proving one tool, requested read-only annotation, Flash-Lite default, caller controls, call IDs, four usage counters, and absence of the removed provider from tracked current content. Run `git diff --check` and `git status --short`.

Expected: every requested invariant is present, removed content search is empty, diff check is clean, and no uncommitted changes remain after the final commit.

- [ ] **Step 3: Create only the public `outsource` repository**

Use the authenticated GitHub browser session or an available authenticated GitHub client. Create exactly one repository named `outsource`, choose **Public**, do not initialize it with remote-generated files, and record its HTTPS URL. Before confirming creation, visually verify the owner, repository name, and public visibility.

- [ ] **Step 4: Push the verified branch**

The authenticated GitHub credential belongs to `ROM-Cloudia`. After GitHub returns the expected repository page, add its exact HTTPS URL as `origin`, push `main`, and set upstream:

```powershell
git remote add origin https://github.com/ROM-Cloudia/outsource.git
git push -u origin main
```

Use the exact owner shown by the authenticated GitHub session; do not invent or substitute it.

- [ ] **Step 5: Verify public state**

Open the exact pushed repository page while signed out if practical, or inspect its visibility badge and repository settings while signed in. Confirm the default branch is `main`, the README renders as the front page, the latest local and remote commit IDs match, and no other repository was created or changed.

- [ ] **Step 6: Commit any verification-only metadata only if necessary**

No commit is expected. If a repository URL must be added to `package.json`, add only that exact URL, rerun `npm run check`, commit it as `chore: link public repository`, push, and reverify matching commit IDs.

# Outsource Gemini Worker Design

## Purpose

Turn the existing two-provider MCP server into `outsource`: one optional Gemini Flash-Lite grunt worker for Codex and Claude Code. The primary coding agent remains responsible for architecture, judgment, verification, integration, and the final answer. The worker receives only the task packet supplied in an individual MCP call and returns untrusted text plus auditable call metadata.

## Scope

The release removes DeepSeek completely from source code, configuration examples, tests, runtime composition, tool discovery, and current documentation. The existing local directory and MCP registration may remain unchanged so installed clients continue to launch the same compiled entry point, while package, server, and public-facing names become `outsource`.

The public GitHub repository will be named `outsource` and only this repository will be created or changed. It will be public from creation. No other local or remote repository is in scope.

## MCP surface

The server exposes exactly one tool: `gemini_worker`.

Its required input is `task`. It continues to accept optional `context` and `instructions`. It additionally accepts:

- `thinking_level`: optional `minimal`, `low`, `medium`, or `high` selection;
- `max_output_tokens`: optional positive integer output allowance.

Both controls are caller choices, so Codex or Claude Code may select them per task. The server resolves omitted controls from environment-configured defaults and rejects choices above environment-configured ceilings. The tool retains `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: false`, and `openWorldHint: true` as explicitly requested.

## Model and controls

The default model is the stable `gemini-3.5-flash-lite`, selected for high-volume extraction, classification, summarization, and mechanical work.

Configuration uses these variables:

- `GEMINI_MODEL`, default `gemini-3.5-flash-lite`;
- `GEMINI_DEFAULT_THINKING_LEVEL`, default `minimal`;
- `GEMINI_MAX_THINKING_LEVEL`, default `high`;
- `GEMINI_DEFAULT_MAX_OUTPUT_TOKENS`, default `8192`;
- `GEMINI_MAX_OUTPUT_TOKENS`, default `32768`.

Thinking levels have the order `minimal < low < medium < high`. Configuration is invalid when a default exceeds its ceiling. Per-call values are resolved before the provider request; invalid or over-ceiling choices produce a sanitized non-retryable `invalid_request` tool error without contacting Gemini.

The provider sends the resolved values in `generationConfig.maxOutputTokens` and `generationConfig.thinkingConfig.thinkingLevel`. Deprecated sampling controls are not sent.

## Call tracking

Every attempted `gemini_worker` call receives a UUID call ID before validation or provider execution. The call ID is returned in both success and error results and written to the append-only JSONL call log.

Each JSONL record contains:

- timestamp, call ID, tool, worker, and actual or requested model;
- latency in milliseconds;
- success state and sanitized error code when applicable;
- input, output, thinking, and total token counts when Gemini supplies them;
- the existing whitespace-normalized task summary;
- full delegated input only when debug logging is explicitly enabled.

Gemini `promptTokenCount`, `candidatesTokenCount`, `thoughtsTokenCount`, and `totalTokenCount` map to the four normalized usage fields. Logging remains non-fatal and configured API-key values remain redacted.

## Error handling

Existing missing-credential, timeout, rate-limit, malformed-response, network, provider, and internal errors remain sanitized. `invalid_request` is added for a caller control outside the configured policy. A failed worker call remains an MCP tool error and does not disconnect the server.

## Documentation and public front page

The README becomes the GitHub front page for `outsource`. It will lead with a concise value proposition, explain the trust boundary, show the one-tool architecture, provide quick-start instructions for Codex and Claude Code, document every environment and per-call control, show result and JSONL examples, and cover privacy, cost controls, development, and verification. It will not claim repository access or autonomous editing.

The old two-worker design and plan are removed so current checked-in documentation has no DeepSeek setup or routing instructions. `AGENTS.md`, `CLAUDE.md`, `.env.example`, package metadata, and examples describe only Gemini.

## Testing and acceptance

Development follows red-green TDD. Tests must prove:

1. MCP discovery exposes exactly `gemini_worker` with `readOnlyHint: true`.
2. No runtime configuration, provider module, prompt, test fixture, or current documentation references DeepSeek.
3. The default model and default/ceiling controls load correctly and invalid configurations fail at startup.
4. Caller-selected controls are accepted within ceilings, resolved when omitted, and rejected before HTTP when over policy.
5. The Gemini HTTP payload contains the resolved output and thinking controls.
6. Every success and failure has a call ID shared by the result and JSONL record.
7. Gemini thinking tokens are recorded separately while total tokens are preserved.
8. Default logs exclude full delegated input and configured secrets; debug logs retain the existing explicit opt-in behavior.
9. The compiled stdio entry point starts outside the project directory and exposes the single tool.
10. Formatting, type checking, all tests, and production build pass from a clean worktree.

The public repository is complete only after the verified commit is pushed to a newly created public `outsource` repository and its public visibility and default branch are confirmed without modifying any other repository.

# Local LLM Workers MCP

A small local MCP server that gives Codex and Claude Code two optional external workers:

- `deepseek_worker` — a heavy engineering contractor for substantial, self-contained implementation work.
- `gemini_worker` — a high-volume context and grunt worker for bulk inspection, extraction, summarisation, and repetitive mechanical work.

The primary agent stays in charge. There is no router, classifier, agent loop, repository crawler, shell tool, queue, database, or worker-to-worker communication.

## Philosophy

```text
Codex or Claude Code (plans and decides)
                 │
                 ├── optionally calls deepseek_worker
                 └── optionally calls gemini_worker
                              │
                    returns untrusted output
                              │
          primary agent reviews, tests, and integrates
```

Tool descriptions and the included `AGENTS.md` / `CLAUDE.md` guidance help the primary agent decide whether delegation is worthwhile. Calling either worker is always optional. A failed call is returned as a normal MCP tool error, so the primary agent can continue on its own.

## Architecture

```text
src/server.ts          MCP definitions only
src/workers/           role prompts, explicit context composition, call coordination
src/providers/         DeepSeek and Gemini HTTP adapters
src/config.ts          environment configuration
src/logger.ts          safe local JSONL logging
src/index.ts           stdio process entry point
```

The server uses the official TypeScript MCP SDK and local stdio transport. Each client launches the same compiled server implementation as a child process; stdio does not require a persistent port or daemon.

## Requirements

- Node.js 20 or newer
- A DeepSeek API key
- A Gemini API key
- Codex CLI/app and/or Claude Code

## Install

After cloning or copying this directory, install dependencies and create the local environment file.

Windows PowerShell:

```powershell
cd C:\path\to\llm-workers-mcp
npm install
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cd /path/to/llm-workers-mcp
npm install
cp .env.example .env
```

Edit `.env`:

```dotenv
DEEPSEEK_API_KEY=your_deepseek_key
GEMINI_API_KEY=your_gemini_key
```

Then build:

```sh
npm run build
```

The executable is `dist/index.js`. It loads `.env` from the project root even when a client launches it from another working directory. A real `.env` is ignored by Git.

## Configuration

All settings are environment variables. Only the two keys are required to use both workers; a missing key disables that worker at call time without preventing the MCP server from starting.

| Variable              | Default                                            | Purpose                                                         |
| --------------------- | -------------------------------------------------- | --------------------------------------------------------------- |
| `DEEPSEEK_API_KEY`    | unset                                              | DeepSeek credential                                             |
| `GEMINI_API_KEY`      | unset                                              | Gemini credential                                               |
| `DEEPSEEK_MODEL`      | `deepseek-v4-pro`                                  | DeepSeek model override                                         |
| `GEMINI_MODEL`        | `gemini-3.6-flash`                                 | Gemini model override                                           |
| `DEEPSEEK_API_URL`    | `https://api.deepseek.com/chat/completions`        | DeepSeek-compatible endpoint                                    |
| `GEMINI_API_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta` | Gemini API base URL                                             |
| `WORKER_TIMEOUT_MS`   | `120000`                                           | Whole-request timeout, including response body                  |
| `WORKER_LOG_FILE`     | `logs/worker-calls.jsonl`                          | Local JSONL path, relative to this project unless absolute      |
| `WORKER_LOG_DEBUG`    | `false`                                            | Include delegated input in logs; see the security warning below |

The model defaults reflect the provider documentation available when this version was built. Change them in `.env` without touching code when your account or provider requires another model.

## Run directly

Most users should let Codex or Claude Code launch the stdio server. For a basic startup check:

```powershell
npm start
```

The process waits for MCP JSON-RPC on stdin and intentionally prints nothing to stdout. Stop it with Ctrl+C.

## Connect Codex

Build first, then use an absolute path:

```powershell
codex mcp add llm-workers -- node "C:\absolute\path\to\llm-workers-mcp\dist\index.js"
codex mcp list
```

macOS/Linux:

```bash
codex mcp add llm-workers -- node /absolute/path/to/llm-workers-mcp/dist/index.js
codex mcp list
```

In Codex, use `/mcp` to inspect connected servers. Codex stores MCP configuration in `~/.codex/config.toml`; the CLI command above manages that entry. The `.env` approach keeps keys out of the command and Codex configuration. See the [official Codex MCP documentation](https://learn.chatgpt.com/docs/extend/mcp?surface=cli).

Copy the contents of `AGENTS.md` into the applicable project or user-level `AGENTS.md` if you want the delegation philosophy available outside this repository.

## Connect Claude Code

Build first, then use the same compiled entry point:

```powershell
claude mcp add --scope user llm-workers -- node "C:\absolute\path\to\llm-workers-mcp\dist\index.js"
claude mcp get llm-workers
```

macOS/Linux:

```bash
claude mcp add --scope user llm-workers -- node /absolute/path/to/llm-workers-mcp/dist/index.js
claude mcp get llm-workers
```

For project-scoped configuration, omit `--scope user`. Claude Code may ask you to approve a project-scoped local server. See the [official Claude Code MCP documentation](https://docs.anthropic.com/en/docs/claude-code/mcp).

Copy the contents of `CLAUDE.md` into the applicable project or user-level `CLAUDE.md` if you want the delegation philosophy available outside this repository.

## Available workers

### `deepseek_worker`

Use for substantial, self-contained engineering execution: whole modules, large refactors, migrations, isolated debugging, alternative implementations, and repetitive coding. The worker is prompted to produce concrete output, respect delegated scope, state uncertainties, and avoid claiming unavailable tool access.

### `gemini_worker`

Use for high-volume context processing and mechanical work: inspecting many supplied files, inventories, API-usage maps, classification, comparisons, log or documentation digestion, pattern extraction, and straightforward repetitive transformations. It is prompted not to redesign or invent missing facts.

Both tools accept:

```json
{
  "task": "Required self-contained delegation",
  "context": "Optional relevant context",
  "instructions": "Optional constraints or output format"
}
```

`context` can instead be labelled chunks:

```json
{
  "task": "Implement the remaining REST handlers.",
  "context": [
    { "label": "Existing implementation", "content": "...users handler..." },
    { "label": "API contract", "content": "...REST contract..." }
  ],
  "instructions": "Return complete changed files and list assumptions."
}
```

A successful result is shaped like:

```json
{
  "ok": true,
  "worker": "deepseek",
  "result": "...",
  "model": "deepseek-v4-pro",
  "usage": {
    "input_tokens": 1200,
    "output_tokens": 800,
    "total_tokens": 2000
  }
}
```

`usage` and individual counts are omitted when the provider does not return them.

## Example delegations

DeepSeek:

> Implement the remaining REST handlers following the supplied users-handler pattern and API contract. Return complete file contents plus assumptions. Do not change routing or persistence architecture.

Gemini:

> Inspect the supplied components and return a table with component name, props, theme tokens, duplicated patterns, deprecated API uses, and notable exceptions. Do not redesign anything.

Poor delegation candidates include architecture decisions, ambiguous cross-cutting work, tiny tasks the primary agent can finish immediately, and anything whose output cannot be reviewed or tested.

## Security and context handling

- Workers receive only `task`, `context`, and `instructions` supplied in that individual tool call.
- The server does not read the repository, filesystem, shell, or unrelated environment variables for workers.
- Never put credentials, private keys, production data, or unrelated proprietary code in delegated context.
- Provider HTTP error bodies are not returned or logged. This avoids reflecting provider payloads that may contain sensitive values.
- Configured API key values are redacted from logs, including debug logs.
- Worker output is untrusted. Review diffs, run tests, and validate factual claims before integration.

## Logging

Each call appends one JSON object to `logs/worker-calls.jsonl` by default. Safe-mode fields are:

- timestamp, tool, worker, and model
- a whitespace-normalized task summary capped at 160 characters
- duration in milliseconds
- token usage when available
- success/failure and a stable error code

Full prompts are not logged by default. `WORKER_LOG_DEBUG=true` additionally logs the delegated task, context, and instructions. Debug logs may contain sensitive source code even though configured API keys are redacted; enable this only deliberately. Logging failures never fail a worker call.

## Errors

Failures use stable codes: `missing_api_key`, `timeout`, `rate_limited`, `malformed_response`, `network_error`, `provider_error`, and `internal_error`. Messages are sanitized and include a `retryable` hint. The MCP server stays connected after a worker failure.

## Testing and development

No test makes a real provider request. HTTP calls and worker services are mocked, while MCP registration and calls are exercised through linked in-memory transports.

```powershell
npm test
npm run typecheck
npm run format:check
npm run build
```

Run the complete local gate with:

```powershell
npm run check
```

Key coverage includes tool registration, both successful provider responses, missing keys, timeouts, rate limits and provider errors, malformed responses, secret-safe logs, labelled context, non-crashing MCP errors, and configuration/model overrides.

Provider references: [DeepSeek chat completions](https://api-docs.deepseek.com/api/create-chat-completion), [Gemini text generation](https://ai.google.dev/gemini-api/docs/generate-content/text-generation), and [MCP TypeScript stdio servers](https://ts.sdk.modelcontextprotocol.io/server).

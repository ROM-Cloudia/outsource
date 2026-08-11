# <img src="assets/logo.svg" width="32" height="32" style="vertical-align: middle; margin-right: 8px;" alt="Gemini Agent logo"> Gemini Agent

> Give Codex or Claude Code a fast, bounded Gemini grunt worker for the context-heavy work that steals attention from engineering.

![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white)
![Model Context Protocol](https://img.shields.io/badge/MCP-stdio-6C47FF)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

Gemini Agent is a small local [Model Context Protocol](https://modelcontextprotocol.io/) server exposing one optional tool: `gemini_worker`. It sends a deliberately bounded task packet to Gemini 3.5 Flash-Lite and returns untrusted text, a correlation ID, and complete token accounting.

It is not a router, autonomous coding agent, repository crawler, shell, queue, or memory system. Your primary agent stays in charge.

```text
Codex or Claude Code                       Gemini Flash-Lite
  plans and decides                              │
         │                                       │
         ├── calls gemini_worker ────────────────┤
         │   with selected context and limits    │
         │                                       │
         └── reviews the result ◀────────────────┘
             tests and integrates
```

## Why Gemini Agent?

Large inventories, logs, documentation sets, classifications, and repetitive comparisons consume context without usually needing the primary agent's strongest judgment. Gemini Agent gives that work a narrow exit ramp:

- one purpose-built high-volume worker;
- no automatic routing or worker-to-worker communication;
- no filesystem, repository, shell, or unrelated environment access;
- caller-selected thinking and output allowances within local hard ceilings;
- a UUID `call_id` and append-only JSONL record for every attempted call;
- explicit input, output, thinking, and total token tracking.

## Quick start

Requirements: Node.js 20 or newer, a Gemini API key, and Codex and/or Claude Code.

```powershell
git clone https://github.com/ROM-Cloudia/gemini-agent.git
Set-Location gemini-agent
npm install
Copy-Item .env.example .env
```

Add your key to `.env`:

```dotenv
GEMINI_API_KEY=your_gemini_key
```

Build the stdio entry point:

```powershell
npm run build
```

Gemini Agent loads `.env` from its own project root even when an MCP client launches it from another working directory. `.env` is ignored by Git.

### GitHub Packages

The release is also published as `@rom-cloudia/gemini-agent` on GitHub Packages. GitHub's npm registry requires authentication even for public packages:

```powershell
npm config set @rom-cloudia:registry https://npm.pkg.github.com
npm install --global @rom-cloudia/gemini-agent
```

## Connect Codex

Use the absolute path to the compiled entry point:

```powershell
codex mcp add gemini-agent -- node "C:\absolute\path\to\gemini-agent\dist\index.js"
codex mcp list
```

Copy the guidance from `AGENTS.md` into the applicable project or user instructions if you want the delegation policy available outside this repository.

## Connect Claude Code

```powershell
claude mcp add --scope user gemini-agent -- node "C:\absolute\path\to\gemini-agent\dist\index.js"
claude mcp get gemini-agent
```

Omit `--scope user` for project-scoped configuration. Copy `CLAUDE.md` into the applicable instructions location if you want the delegation policy elsewhere.

## The tool

`gemini_worker` is intended for extraction, summarisation, inventories, classification, comparison, pattern finding, documentation digestion, and straightforward repetitive transformations.

Its MCP annotations are intentionally:

```json
{
  "readOnlyHint": true,
  "destructiveHint": false,
  "idempotentHint": false,
  "openWorldHint": true
}
```

Every call requires `task`. `context` and `instructions` are optional. Codex or Claude Code may also choose `thinking_level` and `max_output_tokens` for the task; Gemini Agent rejects choices above local policy.

```json
{
  "task": "Inventory deprecated API usage and return a table grouped by package.",
  "context": [
    { "label": "frontend", "content": "...supplied files..." },
    { "label": "backend", "content": "...supplied files..." }
  ],
  "instructions": "Cite each supplied label and preserve exceptions.",
  "thinking_level": "low",
  "max_output_tokens": 4096
}
```

A successful result includes the provider-reported model and usage:

```json
{
  "ok": true,
  "call_id": "11111111-1111-4111-8111-111111111111",
  "worker": "gemini",
  "result": "...",
  "model": "gemini-3.5-flash-lite-001",
  "usage": {
    "input_tokens": 1200,
    "output_tokens": 340,
    "thinking_tokens": 180,
    "total_tokens": 1720
  }
}
```

## Defaults and hard ceilings

Environment variables define startup defaults and maximum caller allowances. Thinking levels are ordered `minimal < low < medium < high`.

| Variable                           | Default                                            | Purpose                                     |
| ----------------------------------- | --------------------------------------------------- | -------------------------------------------- |
| `GEMINI_API_KEY`                   | unset                                              | Required credential                         |
| `GEMINI_MODEL`                     | `gemini-3.5-flash-lite`                            | Model override                              |
| `GEMINI_DEFAULT_THINKING_LEVEL`    | `minimal`                                          | Used when the caller omits thinking         |
| `GEMINI_MAX_THINKING_LEVEL`        | `high`                                             | Highest caller-selectable thinking level    |
| `GEMINI_DEFAULT_MAX_OUTPUT_TOKENS` | `8192`                                             | Used when the caller omits output allowance |
| `GEMINI_MAX_OUTPUT_TOKENS`         | `32768`                                            | Hard caller output ceiling                  |
| `GEMINI_API_BASE_URL`              | `https://generativelanguage.googleapis.com/v1beta` | Gemini API base URL                         |
| `WORKER_TIMEOUT_MS`                | `120000`                                           | Whole request and response timeout          |
| `WORKER_LOG_FILE`                  | `logs/worker-calls.jsonl`                          | Append-only local call log                  |
| `WORKER_LOG_DEBUG`                 | `false`                                            | Include full delegated input in local logs  |

Startup fails when a default exceeds its ceiling. Calls outside policy fail locally with `invalid_request` before contacting Gemini.

## Call tracking

Every attempt receives a UUID before policy validation or network access. The same ID appears in the result and JSONL record, making failures and successful responses easy to correlate.

```json
{
  "timestamp": "2026-08-10T10:00:00.000Z",
  "callId": "11111111-1111-4111-8111-111111111111",
  "tool": "gemini_worker",
  "worker": "gemini",
  "model": "gemini-3.5-flash-lite-001",
  "taskSummary": "Inventory deprecated API usage",
  "durationMs": 842,
  "success": true,
  "usage": {
    "input_tokens": 1200,
    "output_tokens": 340,
    "thinking_tokens": 180,
    "total_tokens": 1720
  }
}
```

Default logs include metadata and the short task summary, not full context or instructions. `WORKER_LOG_DEBUG=true` opts into full delegated-input logging. Logging failure never fails the worker call.

## Privacy, cost, and trust

- Send only context needed for the individual task.
- Never delegate credentials, private keys, production secrets, or unrelated proprietary data.
- Each call uses a remote Gemini API and may incur provider charges.
- Output and thinking ceilings bound caller discretion but do not guarantee a fixed bill.
- Configured API-key values are redacted from local logs; provider error bodies are neither logged nor returned.
- `readOnlyHint: true` describes the worker's task contract. Calls still access an external API and append local audit metadata.
- Treat every result as untrusted. Validate facts and run the primary project's tests before integration.

## Errors

Failures return a sanitized error with a stable code and retryability hint: `missing_api_key`, `invalid_request`, `timeout`, `rate_limited`, `malformed_response`, `network_error`, `provider_error`, or `internal_error`. A failed call does not disconnect the MCP server.

## Development

No automated test contacts a paid API. Provider HTTP calls and worker services are mocked; MCP discovery and invocation use linked in-memory transports, plus a compiled stdio smoke test.

```powershell
npm test
npm run typecheck
npm run format:check
npm run build
```

Run the complete local gate:

```powershell
npm run check
```

Provider references: [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), [Gemini thinking controls](https://ai.google.dev/gemini-api/docs/thinking), and [MCP TypeScript servers](https://ts.sdk.modelcontextprotocol.io/server).

## License

[MIT](LICENSE)

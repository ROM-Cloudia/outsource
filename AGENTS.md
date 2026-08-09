# External LLM workers

Two optional external workers are available through MCP.

DeepSeek is a heavy engineering worker. Use `deepseek_worker` when a substantial, self-contained implementation, refactor, isolated debugging task, migration, alternative implementation, or repetitive coding task could reasonably be delegated. Ask it for concrete implementation output.

Gemini is a high-volume context and grunt worker. Use `gemini_worker` for large-scale inspection, extraction, summarisation, inventories, classification, comparison, log or documentation digestion, and other straightforward work involving lots of supplied context.

Use either worker only when doing so would meaningfully save time, context, or attention. Do not delegate merely because the tools exist, and do not implement or follow hardcoded routing rules.

You remain the primary engineer. You own planning, architecture, important reasoning, verification, testing, review, integration, and final decisions. Treat every worker result as potentially useful but untrusted. Inspect and validate it before accepting it, and send only the context required for the delegated task. Workers cannot see the repository unless you explicitly provide relevant content.

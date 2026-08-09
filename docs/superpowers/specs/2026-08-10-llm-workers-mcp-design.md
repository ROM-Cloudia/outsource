# Local LLM Workers MCP Design

## Purpose

Build one small local stdio MCP server that exposes two optional tools to Codex and Claude Code. `deepseek_worker` is a delegated implementation worker; `gemini_worker` is a high-volume context and mechanical-work worker. The client remains the primary engineer and there is no automatic routing.

## Architecture

The MCP layer registers exactly two tools and validates only explicitly supplied `task`, `context`, and `instructions` fields. Worker modules add stable role prompts and coordinate provider calls plus logging. Provider adapters own the two HTTP API formats and expose one narrow shared response shape; changing a model or provider endpoint does not affect MCP registration.

The server uses local stdio, so both clients launch the same compiled Node.js entry point. It never reads repositories, executes commands, forwards process environment, or provides worker-to-worker communication.

## Inputs and results

Each tool accepts a required non-empty task, optional instructions, and optional context as either one string or labelled chunks. Successful calls return the worker name, provider result, actual model, and token counts when supplied. Failures return a sanitized typed error as an MCP tool error without terminating the server.

## Configuration and security

API keys, models, endpoints, timeout, log path, and optional debug logging are environment-controlled. `.env` is supported for convenient local startup and ignored by Git. Safe logs contain timestamp, tool, worker, model, task summary, duration, usage, and outcome; full task/context/instructions appear only when debug logging is explicitly enabled. Authorization headers, API keys, and raw provider error bodies are never logged or returned.

## Error handling

Provider adapters distinguish missing credentials, timeouts, rate limits, malformed success payloads, network failures, and other provider HTTP failures. Errors include a stable code and retryability hint. Logging failures are non-fatal.

## Tests

Vitest tests exercise MCP discovery and calls through in-memory transports, both mocked providers, missing credentials, provider errors, response validation, configuration overrides, and default-log secret exclusion. No test contacts a paid API.

## Non-goals

There is no router, classifier, autonomous loop, queue, persistence database, dashboard, repository ingestion, filesystem or shell tool, retries, RAG, embeddings, or long-term memory.

import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import type { LocalLogger, LogEvent } from "./types.js";

export interface JsonlLoggerOptions {
  filePath: string;
  debug: boolean;
  secrets?: Array<string | undefined>;
}

function redact(value: unknown, secrets: string[]): unknown {
  if (typeof value === "string") {
    return secrets.reduce(
      (current, secret) => current.replaceAll(secret, "[REDACTED]"),
      value,
    );
  }
  if (Array.isArray(value)) return value.map((item) => redact(item, secrets));
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redact(item, secrets)]),
    );
  }
  return value;
}

export class JsonlLogger implements LocalLogger {
  private readonly secrets: string[];

  constructor(private readonly options: JsonlLoggerOptions) {
    this.secrets = (options.secrets ?? []).filter(
      (secret): secret is string =>
        typeof secret === "string" && secret.length > 0,
    );
  }

  async log(event: LogEvent): Promise<void> {
    const { input, ...safeFields } = event;
    const record = this.options.debug ? { ...safeFields, input } : safeFields;
    const line = `${JSON.stringify(redact(record, this.secrets))}\n`;

    try {
      await mkdir(dirname(this.options.filePath), { recursive: true });
      await appendFile(this.options.filePath, line, "utf8");
    } catch {
      process.stderr.write("llm-workers-mcp: unable to write local call log\n");
    }
  }
}

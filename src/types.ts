export type WorkerName = "deepseek" | "gemini";
export type WorkerToolName = "deepseek_worker" | "gemini_worker";

export interface ContextChunk {
  label: string;
  content: string;
}

export interface WorkerInput {
  task: string;
  context?: string | ContextChunk[] | undefined;
  instructions?: string | undefined;
}

export interface TokenUsage {
  input_tokens?: number | undefined;
  output_tokens?: number | undefined;
  total_tokens?: number | undefined;
}

export interface ProviderPrompt {
  system: string;
  user: string;
}

export interface ProviderResult {
  result: string;
  model: string;
  usage?: TokenUsage;
}

export interface Provider {
  readonly model: string;
  run(prompt: ProviderPrompt): Promise<ProviderResult>;
}

export type WorkerCallResult =
  | {
      ok: true;
      worker: WorkerName;
      result: string;
      model: string;
      usage?: TokenUsage;
    }
  | {
      ok: false;
      worker: WorkerName;
      model: string;
      error: {
        code: string;
        message: string;
        retryable: boolean;
      };
    };

export interface WorkerService {
  run(input: WorkerInput): Promise<WorkerCallResult>;
}

export interface LogEvent {
  timestamp: string;
  tool: WorkerToolName;
  worker: WorkerName;
  model: string;
  taskSummary: string;
  durationMs: number;
  success: boolean;
  usage?: TokenUsage;
  errorCode?: string;
  input: WorkerInput;
}

export interface LocalLogger {
  log(event: LogEvent): Promise<void>;
}

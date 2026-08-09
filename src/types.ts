export type WorkerName = "deepseek" | "gemini";
export type WorkerToolName = "deepseek_worker" | "gemini_worker";
export type ThinkingLevel = "minimal" | "low" | "medium" | "high";

export interface ContextChunk {
  label: string;
  content: string;
}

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

export interface TokenUsage {
  input_tokens?: number | undefined;
  output_tokens?: number | undefined;
  thinking_tokens?: number | undefined;
  total_tokens?: number | undefined;
}

export interface ProviderPrompt {
  system: string;
  user: string;
  controls: ResolvedGeminiControls;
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
      call_id: string;
      worker: WorkerName;
      result: string;
      model: string;
      usage?: TokenUsage;
    }
  | {
      ok: false;
      call_id: string;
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
  callId: string;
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

export type ProviderErrorCode =
  | "missing_api_key"
  | "timeout"
  | "rate_limited"
  | "malformed_response"
  | "network_error"
  | "provider_error"
  | "invalid_request"
  | "internal_error";

export class ProviderError extends Error {
  constructor(
    public readonly code: ProviderErrorCode,
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export function toSafeProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;

  return new ProviderError(
    "internal_error",
    "The worker failed unexpectedly. The primary agent can continue without it.",
    false,
  );
}

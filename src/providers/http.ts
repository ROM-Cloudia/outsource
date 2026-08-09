import { ProviderError } from "../errors.js";

export async function postJson(
  provider: "DeepSeek" | "Gemini",
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, signal: controller.signal });
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        throw new ProviderError(
          "timeout",
          `${provider} request timed out after ${timeoutMs} ms.`,
          true,
        );
      }
      throw new ProviderError(
        "network_error",
        `${provider} could not be reached due to a network error.`,
        true,
      );
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      if (response.status === 429) {
        throw new ProviderError(
          "rate_limited",
          `${provider} rate limit reached. Try again later or continue without the worker.`,
          true,
        );
      }
      throw new ProviderError(
        "provider_error",
        `${provider} request failed with HTTP ${response.status}.`,
        response.status === 408 || response.status >= 500,
      );
    }

    try {
      return await response.json();
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        throw new ProviderError(
          "timeout",
          `${provider} request timed out after ${timeoutMs} ms.`,
          true,
        );
      }
      if (error instanceof TypeError) {
        throw new ProviderError(
          "network_error",
          `${provider} response was interrupted by a network error.`,
          true,
        );
      }
      throw new ProviderError(
        "malformed_response",
        `${provider} returned a malformed JSON response.`,
        false,
      );
    }
  } finally {
    clearTimeout(timer);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function numeric(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

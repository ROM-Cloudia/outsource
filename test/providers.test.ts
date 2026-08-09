import { describe, expect, it, vi } from "vitest";

import { ProviderError } from "../src/errors.js";
import { GeminiProvider } from "../src/providers/gemini.js";

const prompt = {
  system: "system role",
  user: "do the task",
  controls: { thinkingLevel: "low" as const, maxOutputTokens: 4096 },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("GeminiProvider", () => {
  it("fails clearly when its API key is missing", async () => {
    const provider = new GeminiProvider({
      apiKey: undefined,
      apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-3.5-flash-lite",
      timeoutMs: 1000,
    });

    await expect(provider.run(prompt)).rejects.toMatchObject({
      code: "missing_api_key",
    });
  });

  it("sends resolved controls and returns complete token usage", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        modelVersion: "gemini-3.5-flash-lite-001",
        candidates: [
          {
            content: { parts: [{ text: "inventory" }, { text: " complete" }] },
          },
        ],
        usageMetadata: {
          promptTokenCount: 100,
          candidatesTokenCount: 20,
          thoughtsTokenCount: 31,
          totalTokenCount: 151,
        },
      }),
    );
    const provider = new GeminiProvider(
      {
        apiKey: "gem-secret",
        apiBaseUrl: "https://gem.example/v1beta/",
        model: "gemini-3.5-flash-lite",
        timeoutMs: 1000,
      },
      fetchMock,
    );

    await expect(provider.run(prompt)).resolves.toEqual({
      result: "inventory complete",
      model: "gemini-3.5-flash-lite-001",
      usage: {
        input_tokens: 100,
        output_tokens: 20,
        thinking_tokens: 31,
        total_tokens: 151,
      },
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      "https://gem.example/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("gem-secret");
    expect(JSON.parse(String(init?.body))).toEqual({
      systemInstruction: { parts: [{ text: "system role" }] },
      contents: [{ role: "user", parts: [{ text: "do the task" }] }],
      generationConfig: {
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: "low" },
      },
    });
  });

  it("maps rate limits without returning the provider body", async () => {
    const response = jsonResponse({ error: { message: "gem-secret" } }, 429);
    const cancel = vi.spyOn(response.body!, "cancel");
    const provider = new GeminiProvider(
      {
        apiKey: "gem-secret",
        apiBaseUrl: "https://gem.example/v1beta",
        model: "gemini-3.5-flash-lite",
        timeoutMs: 1000,
      },
      vi.fn<typeof fetch>().mockResolvedValue(response),
    );

    const error = await provider.run(prompt).catch((value: unknown) => value);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ code: "rate_limited", retryable: true });
    expect(String(error)).not.toContain("gem-secret");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("maps provider errors and malformed responses", async () => {
    const errorResponse = jsonResponse({}, 500);
    const cancel = vi.spyOn(errorResponse.body!, "cancel");
    const errorProvider = new GeminiProvider(
      {
        apiKey: "key",
        apiBaseUrl: "https://gem.example/v1beta",
        model: "gemini-3.5-flash-lite",
        timeoutMs: 1000,
      },
      vi.fn<typeof fetch>().mockResolvedValue(errorResponse),
    );
    const malformedProvider = new GeminiProvider(
      {
        apiKey: "key",
        apiBaseUrl: "https://gem.example/v1beta",
        model: "gemini-3.5-flash-lite",
        timeoutMs: 1000,
      },
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ candidates: [] })),
    );

    await expect(errorProvider.run(prompt)).rejects.toMatchObject({
      code: "provider_error",
      retryable: true,
    });
    expect(cancel).toHaveBeenCalledOnce();
    await expect(malformedProvider.run(prompt)).rejects.toMatchObject({
      code: "malformed_response",
      retryable: false,
    });
  });

  it.each([
    [new DOMException("aborted", "AbortError"), "timeout", true],
    [new TypeError("socket failed"), "network_error", true],
  ])("maps fetch failure %#", async (reason, code, retryable) => {
    const provider = new GeminiProvider(
      {
        apiKey: "key",
        apiBaseUrl: "https://gem.example/v1beta",
        model: "gemini-3.5-flash-lite",
        timeoutMs: 1000,
      },
      vi.fn<typeof fetch>().mockRejectedValue(reason),
    );

    await expect(provider.run(prompt)).rejects.toMatchObject({
      code,
      retryable,
    });
  });

  it("maps an aborted response body to a timeout", async () => {
    const stalledResponse = {
      ok: true,
      status: 200,
      json: vi
        .fn()
        .mockRejectedValue(new DOMException("aborted", "AbortError")),
    } as unknown as Response;
    const provider = new GeminiProvider(
      {
        apiKey: "key",
        apiBaseUrl: "https://gem.example/v1beta",
        model: "gemini-3.5-flash-lite",
        timeoutMs: 1000,
      },
      vi.fn<typeof fetch>().mockResolvedValue(stalledResponse),
    );

    await expect(provider.run(prompt)).rejects.toMatchObject({
      code: "timeout",
      retryable: true,
    });
  });
});

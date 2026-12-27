import { afterEach, expect, it, vi } from "vitest";
import { api, ApiError, shouldRetryQuery } from "./api";

afterEach(() => vi.unstubAllGlobals());

it("preserves Retry-After and skips automatic retries on rate limits", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ error: "Wait" }, {
    status: 429, headers: { "Retry-After": "42" },
  }));
  const error = await api.activity("fixture", "EUW", "es_ES").catch((error: Error) => error);
  expect(error).toMatchObject({ status: 429, retryAfterSeconds: 42 });
  expect(error instanceof ApiError && shouldRetryQuery(0, error)).toBe(false);
  expect(shouldRetryQuery(0, new ApiError(502, "Unavailable"))).toBe(true);
  expect(shouldRetryQuery(1, new ApiError(502, "Unavailable"))).toBe(false);
});

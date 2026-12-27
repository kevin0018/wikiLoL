import { ZodError, type ZodType } from "zod";

export async function fetchJson<T>(
  url: string,
  init?: RequestInit,
  schema?: ZodType<T>,
  onSuccessHeaders?: (headers: Headers) => void,
): Promise<T> {
  const response = await fetch(url, init);

  if (!response.ok) {
    const detail = await response.text();
    throw new UpstreamError(response.status, detail, response.headers.get("Retry-After"));
  }

  onSuccessHeaders?.(response.headers);
  const payload: unknown = await response.json();
  if (!schema) {
    return payload as T;
  }

  try {
    return schema.parse(payload);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new UpstreamPayloadError(error);
    }
    throw error;
  }
}

export class UpstreamError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: string,
    public readonly retryAfter: string | null = null,
  ) {
    super(`Upstream request failed with status ${status}`);
  }
}

export class RiotRateLimitError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("Riot API rate limit exceeded");
  }
}

export class UpstreamPayloadError extends Error {
  constructor(public readonly cause: ZodError) {
    super("Upstream response did not match the expected schema");
  }
}

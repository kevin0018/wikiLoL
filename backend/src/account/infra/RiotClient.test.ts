import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { UpstreamPayloadError } from "../../shared/http.js";
import { RiotClient } from "./RiotClient.js";

const payload = z.object({ id: z.number() });
const host = "europe.example";
const json = () => Response.json({ id: 1 });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("RIOT_API_KEY", "fixture-key");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("coalesces requests, expires successful results and drops invalid payloads", async () => {
  const fetchMock = vi.fn(async () => json()).mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal("fetch", fetchMock);
  const client = new RiotClient();
  const read = () => client.get(host, "/ranks", payload);
  await expect(read()).rejects.toBeInstanceOf(UpstreamPayloadError);
  await expect(Promise.all([read(), read()])).resolves.toEqual([{ id: 1 }, { id: 1 }]);
  await read();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(60_000);
  await read();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("bounds bursts and the rolling two-minute total across all hosts, including retries", async () => {
  const fetchMock = vi.fn(async () => json());
  vi.stubGlobal("fetch", fetchMock);
  const client = new RiotClient();
  const read = (i: number) => client.get(i % 2 ? host : "kr.example", `/matches/${i}`, payload);
  const first = Promise.all(Array.from({ length: 19 }, (_, i) => read(i)));
  await vi.advanceTimersByTimeAsync(999);
  expect(fetchMock).toHaveBeenCalledTimes(18);
  await vi.advanceTimersByTimeAsync(1);
  await first;
  for (let i = 19; i < 95; i++) {
    if (i % 18 === 0) await vi.advanceTimersByTimeAsync(1000);
    await read(i);
  }
  await expect(read(95)).rejects.toMatchObject({ retryAfterSeconds: 115 });
  expect(fetchMock).toHaveBeenCalledTimes(95);
  await vi.advanceTimersByTimeAsync(115_000);
  await read(95);
  expect(fetchMock).toHaveBeenCalledTimes(96);
});

it("uses application counters from other instances and still serves cache hits", async () => {
  const fetchMock = vi.fn(async () => json()).mockResolvedValueOnce(Response.json({ id: 1 }, {
    headers: { "X-App-Rate-Limit": "20:1,100:120", "X-App-Rate-Limit-Count": "94:120,1:1" },
  }));
  vi.stubGlobal("fetch", fetchMock);
  const client = new RiotClient();
  await client.get(host, "/a", payload);
  await client.get(host, "/a", payload);
  await client.get(host, "/b", payload);
  await expect(client.get(host, "/c", payload)).rejects.toMatchObject({ retryAfterSeconds: 120 });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("rechecks cooldowns for waiting calls and keeps the longest overlapping Retry-After", async () => {
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  const fetchMock = vi.fn(async () => json())
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "Thu, 01 Jan 2026 00:00:12 GMT" } }))
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "3" } }));
  vi.stubGlobal("fetch", fetchMock);
  const client = new RiotClient();
  const requests = Promise.allSettled(Array.from({ length: 19 }, (_, i) => client.get(host, `/${i}`, payload)));
  await vi.advanceTimersByTimeAsync(1000);
  expect((await requests)[18]).toMatchObject({ status: "rejected", reason: { retryAfterSeconds: 11 } });
  expect(fetchMock).toHaveBeenCalledTimes(18);
});

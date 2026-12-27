import type { ZodType } from "zod";
import { fetchJson, RiotRateLimitError, UpstreamError } from "../../shared/http.js";

const MAX_ENTRIES = 512;
const MAX_PENDING = 64;
const BURST = 18;
const LONG_LIMIT = 95;
const LONG_WINDOW_MS = 120_000;
const MAX_QUEUE_MS = 2500;

function retryDeadline(value: string | null, now: number): number {
  const deadline = value && /^\d+$/.test(value)
    ? now + Number(value) * 1000
    : Date.parse(value ?? "");
  return Number.isSafeInteger(deadline) && deadline > now ? deadline : now + 5000;
}

function limited(deadline: number, now: number) {
  return new RiotRateLimitError(Math.ceil((deadline - now) / 1000));
}

interface Allowance {
  remaining: number;
  until: number;
}

// One instance serves every account and league handler in a warm function.
// The local budget is deliberately shared even across regional and platform hosts.
export class RiotClient {
  private readonly cache = new Map<string, { value: unknown; expiresAt: number }>();
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly blockedUntil = new Map<string, number>();
  private readonly allowances = new Map<string, Map<number, Allowance>>();
  private starts: number[] = [];

  async get<T>(host: string, path: string, schema: ZodType<T>, ttlMs = 60_000): Promise<T> {
    const url = `https://${host}${path}`;
    // Each Riot resource URL has a single schema, independent of the UI locale.
    const cached = this.cache.get(url);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;

    const existing = this.pending.get(url);
    if (existing) return existing as Promise<T>;
    if (this.pending.size >= MAX_PENDING) throw new RiotRateLimitError(3);

    const request = this.send(host, url, schema, Date.now() + MAX_QUEUE_MS);
    this.pending.set(url, request);
    try {
      const value = await request;
      this.cache.delete(url);
      if (this.cache.size >= MAX_ENTRIES) {
        const oldest = this.cache.keys().next();
        if (!oldest.done) this.cache.delete(oldest.value);
      }
      this.cache.set(url, { value, expiresAt: Date.now() + ttlMs });
      return value;
    } finally {
      this.pending.delete(url);
    }
  }

  // The application counters include requests from other warm functions. Reserve
  // headroom and pause this host for a full window when a counter approaches its cap.
  private observeUsage(host: string, headers: Headers) {
    const limits = headers.get("X-App-Rate-Limit");
    const counts = headers.get("X-App-Rate-Limit-Count");
    if (!limits || !counts) return;

    const windows = this.allowances.get(host) ?? new Map<number, Allowance>();
    this.allowances.set(host, windows);
    const usage = new Map(counts.split(",").map((pair) => {
      const [count, seconds] = pair.split(":").map(Number);
      return [seconds, count];
    }));
    for (const pair of limits.split(",")) {
      const [limit, seconds] = pair.split(":").map(Number);
      const used = usage.get(seconds);
      if (!limit || !seconds || !used || !Number.isSafeInteger(seconds * 1000)) continue;
      const remaining = Math.floor(limit * 0.95) - used;
      const previous = windows.get(seconds);
      if (!previous || previous.until <= Date.now() || remaining < previous.remaining) {
        windows.set(seconds, { remaining, until: Date.now() + seconds * 1000 });
      }
    }
  }

  private async send<T>(host: string, url: string, schema: ZodType<T>, queueDeadline: number): Promise<T> {
    const apiKey = process.env.RIOT_API_KEY;
    if (!apiKey) throw new Error("RIOT_API_KEY no está configurada.");

    // Recheck both sliding windows and any new cooldown after waking up.
    for (;;) {
      const now = Date.now();
      this.starts = this.starts.filter((time) => time + LONG_WINDOW_MS > now);
      const reset = this.starts.length >= LONG_LIMIT ? this.starts[0]! + LONG_WINDOW_MS : 0;
      const blocked = Math.max(reset, this.blockedUntil.get(host) ?? 0);
      if (blocked > now) throw limited(blocked, now);

      let next = (this.starts.at(-BURST) ?? -Infinity) + 1000;
      const windows = this.allowances.get(host);
      windows?.forEach(({ remaining, until }) => {
        if (remaining <= 0) next = Math.max(next, until);
      });

      if (next <= now) {
        windows?.forEach((window) => {
          if (window.until > now) window.remaining--;
        });
        this.starts.push(now);
        break;
      }
      if (next > queueDeadline) throw limited(next, now);
      await new Promise((resolve) => setTimeout(resolve, next - now));
    }

    try {
      return await fetchJson(url, { headers: { "X-Riot-Token": apiKey } }, schema,
        (headers) => this.observeUsage(host, headers));
    } catch (error) {
      if (!(error instanceof UpstreamError) || error.status !== 429) throw error;
      const now = Date.now();
      const until = Math.max(this.blockedUntil.get(host) ?? 0, retryDeadline(error.retryAfter, now));
      this.blockedUntil.set(host, until);
      throw limited(until, now);
    }
  }
}

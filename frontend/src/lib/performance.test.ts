import { accountActivitySchema, type RecentMatch } from "@wikilol/contracts";
import { expect, it } from "vitest";
import { summarizePerformance } from "./performance";

const base = accountActivitySchema.parse({
  mostPlayed: [],
  matches: [{
    matchId: "EUW1_1", championName: "Ahri", championImageUrl: null, win: true,
    kills: 4, deaths: 0, assists: 6, queueId: 420, durationSeconds: 1200, startedAt: 1,
  }],
}).matches[0]!;

function game(overrides: Partial<RecentMatch> = {}): RecentMatch {
  return { ...base, ...overrides };
}

it("keeps legacy payloads, unassigned roles and missing metrics distinct from zero", () => {
  expect(summarizePerformance([])).toBeNull();
  expect(summarizePerformance([game({ win: false })])?.champions).toEqual([]);
  expect(summarizePerformance([game()])).toMatchObject({
    kda: null, csPerMinute: null, participation: null, trend: null,
    roles: [{ position: null, games: 1, wins: 1 }],
  });
  expect(summarizePerformance([game({ farm: 0, killParticipation: 0 })])).toMatchObject({
    csPerMinute: 0, participation: 0,
  });
});

it("weights CS by valid minutes, combines KDA totals and averages only known participation", () => {
  const summary = summarizePerformance([
    game({ farm: 120, killParticipation: 0 }),
    game({ farm: 300, durationSeconds: 2400, deaths: 4, killParticipation: 81 }),
    game({ farm: 10, durationSeconds: 0 }),
    game(),
  ]);
  expect(summary).toMatchObject({ kda: 10, csPerMinute: 7, participation: 41, trend: null });
});

it("compares the newest equal windows and excludes older games", () => {
  const history = Array.from({ length: 22 }, (_, i) => game({ win: i < 7 || i >= 18 }));
  expect(summarizePerformance(history)).toMatchObject({ games: 20, wins: 9, trend: { size: 10, points: 50 } });
  expect(summarizePerformance(history.slice(4, 11).reverse())?.trend).toEqual({ size: 3, points: -67 });
});

it("orders champions by wins then fewer losses, and keeps each role's record", () => {
  const summary = summarizePerformance([
    game({ position: "MIDDLE" }), game({ position: "MIDDLE", win: false }),
    game({ championName: "Vi", position: "JUNGLE" }),
    game({ championName: "Ashe", position: "BOTTOM" }), game({ championName: "Ashe", position: "BOTTOM" }),
    game({ championName: "Jax", win: false }),
  ]);
  expect(summary?.champions.map(({ name }) => name)).toEqual(["Ashe", "Vi", "Ahri"]);
  expect(summary?.roles).toEqual([
    { position: "MIDDLE", games: 2, wins: 1 }, { position: "BOTTOM", games: 2, wins: 2 },
    { position: "JUNGLE", games: 1, wins: 1 }, { position: null, games: 1, wins: 0 },
  ]);
});

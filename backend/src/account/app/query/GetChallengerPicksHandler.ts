import type { MostPlayedChampion } from "../../domain/model/AccountReadModels.js";
import type { AccountRepository } from "../../domain/repository/AccountRepository.js";
import type { Region } from "../../domain/value-object/Region.js";

export const CHALLENGER_PICKS_TTL_SECONDS = 300;
const RECENT_MATCH_COUNT = 5;
const RECENT_CHAMPION_COUNT = 3;
const MAX_CACHE_ENTRIES = 256;

type PlayerPicks = MostPlayedChampion[] | null;

export class GetChallengerPicksHandler {
  private readonly cache = new Map<string, { picks: MostPlayedChampion[]; expiresAt: number }>();
  private readonly pending = new Map<string, Promise<PlayerPicks>>();

  constructor(private readonly repository: Pick<AccountRepository, "getMostPlayed">) {}

  async execute(
    puuids: string[],
    region: Region,
    locale: string,
  ): Promise<Record<string, PlayerPicks>> {
    const now = Date.now();
    const players = [...new Set(puuids)].map((puuid) => {
      const key = JSON.stringify([puuid, region.value, locale]);
      const cached = this.cache.get(key);
      if (cached && cached.expiresAt > now) return [puuid, cached.picks] as const;

      let request = this.pending.get(key);
      if (!request) {
        request = this.fetchPicks(key, puuid, region, locale);
        this.pending.set(key, request);
      }
      return [puuid, request] as const;
    });

    const entries = await Promise.all(
      players.map(async ([puuid, picks]) => [puuid, await picks] as const),
    );
    return Object.fromEntries(entries);
  }

  private async fetchPicks(
    key: string,
    puuid: string,
    region: Region,
    locale: string,
  ): Promise<PlayerPicks> {
    try {
      const picks = await this.repository.getMostPlayed(
        puuid, region, RECENT_MATCH_COUNT, RECENT_CHAMPION_COUNT, locale,
      );
      this.cache.delete(key);
      if (this.cache.size >= MAX_CACHE_ENTRIES) {
        const oldest = this.cache.keys().next();
        if (!oldest.done) this.cache.delete(oldest.value);
      }
      this.cache.set(key, {
        picks,
        expiresAt: Date.now() + CHALLENGER_PICKS_TTL_SECONDS * 1000,
      });
      return picks;
    } catch {
      return null;
    } finally {
      this.pending.delete(key);
    }
  }
}

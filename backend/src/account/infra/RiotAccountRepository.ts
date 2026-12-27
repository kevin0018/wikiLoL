import { matchPositionSchema, type MatchDetails, type MatchHistoryPage, type RecentMatch } from "@wikilol/contracts";
import type {
  AccountActivity,
  AccountProfile,
  AccountRank,
  ChallengerEntry,
  ChampionMastery,
  MostPlayedChampion,
} from "../domain/model/AccountReadModels.js";
import type { AccountRepository } from "../domain/repository/AccountRepository.js";
import type { QueueType } from "../domain/value-object/QueueType.js";
import type {
  Region,
  RegionCode,
} from "../domain/value-object/Region.js";
import { z } from "zod";
import { dataDragonClient, type DataDragonClient } from "../../champion/infra/DataDragonClient.js";
import { RiotClient } from "./RiotClient.js";

const platformHosts: Record<RegionCode, string> = {
  EUW: "euw1.api.riotgames.com",
  EUNE: "eun1.api.riotgames.com",
  NA: "na1.api.riotgames.com",
  LAN: "la1.api.riotgames.com",
  LAS: "la2.api.riotgames.com",
  KR: "kr.api.riotgames.com",
  JP: "jp1.api.riotgames.com",
  BR: "br1.api.riotgames.com",
  OCE: "oc1.api.riotgames.com",
  TR: "tr1.api.riotgames.com",
  RU: "ru.api.riotgames.com",
};

const regionalHosts: Record<RegionCode, string> = {
  EUW: "europe.api.riotgames.com",
  EUNE: "europe.api.riotgames.com",
  NA: "americas.api.riotgames.com",
  LAN: "americas.api.riotgames.com",
  LAS: "americas.api.riotgames.com",
  KR: "asia.api.riotgames.com",
  JP: "asia.api.riotgames.com",
  BR: "americas.api.riotgames.com",
  OCE: "sea.api.riotgames.com",
  TR: "europe.api.riotgames.com",
  RU: "europe.api.riotgames.com",
};

const riotAccountSchema = z.object({
  puuid: z.string(),
  gameName: z.string(),
  tagLine: z.string(),
});

const summonerSchema = z.object({
  puuid: z.string(),
  profileIconId: z.number(),
  summonerLevel: z.number(),
});

const rankSchema = z.object({
  queueType: z.string(),
  tier: z.string(),
  rank: z.string(),
  leaguePoints: z.number(),
  wins: z.number(),
  losses: z.number(),
});

const masterySchema = z.object({
  championId: z.number(),
  championPoints: z.number(),
});

const itemSlot = z.number().int().nonnegative().default(0);

const matchSchema = z.object({
  info: z.object({
    queueId: z.number().int().nonnegative().default(0),
    gameDuration: z.number().int().nonnegative().default(0),
    gameStartTimestamp: z.number().int().nonnegative().default(0),
    gameVersion: z.string().default(""),
    teams: z.array(z.object({ teamId: z.number(), win: z.boolean().default(false) })).default([]),
    participants: z.array(
      z.object({
        puuid: z.string(),
        championId: z.number(),
        championName: z.string().optional(),
        teamId: z.number().default(0),
        teamPosition: matchPositionSchema.nullable().catch(null),
        playerSubteamId: z.number().default(0),
        riotIdGameName: z.string().default(""),
        riotIdTagline: z.string().default(""),
        summonerName: z.string().default(""),
        totalDamageDealtToChampions: z.number().int().nonnegative().optional(),
        goldEarned: z.number().int().nonnegative().optional(),
        totalMinionsKilled: z.number().int().nonnegative().optional(),
        neutralMinionsKilled: z.number().int().nonnegative().optional(),
        item0: itemSlot,
        item1: itemSlot,
        item2: itemSlot,
        item3: itemSlot,
        item4: itemSlot,
        item5: itemSlot,
        item6: itemSlot,
        win: z.boolean().default(false),
        kills: z.number().int().nonnegative().default(0),
        largestMultiKill: z.number().int().nonnegative().default(0),
        deaths: z.number().int().nonnegative().default(0),
        assists: z.number().int().nonnegative().default(0),
      }),
    ),
  }),
});

const challengerSchema = z.object({
  entries: z.array(
    z
      .object({
        puuid: z.string(),
        leaguePoints: z.number().default(0),
        wins: z.number().default(0),
        losses: z.number().default(0),
      })
      .passthrough(),
  ),
});

type RiotAccount = z.infer<typeof riotAccountSchema>;

type MatchInfo = z.infer<typeof matchSchema>["info"];

interface PlayerMatch {
  matchId: string;
  info: Omit<MatchInfo, "participants">;
  player: MatchInfo["participants"][number];
  killParticipation: number | null;
}

interface PlayerMatchPage {
  matches: PlayerMatch[];
  count: number;
}

function matchItemPatch(gameVersion: string): string | undefined {
  const release = gameVersion.match(/^([0-9]+\.[0-9]+)\./)?.[1];
  return release && `${release}.1`;
}

function matchItemIds(player: PlayerMatch["player"]): number[] {
  return [player.item0, player.item1, player.item2, player.item3, player.item4, player.item5, player.item6];
}

function itemImageUrl(patch: string, id: number): string {
  return `/api/assets/item/${patch}/${id}.png`;
}

function playerFarm(player: PlayerMatch["player"]): number | null {
  const { totalMinionsKilled, neutralMinionsKilled } = player;
  return totalMinionsKilled === undefined && neutralMinionsKilled === undefined
    ? null
    : (totalMinionsKilled ?? 0) + (neutralMinionsKilled ?? 0);
}

const ACTIVITY_PAGE_SIZE = 20;
export const MAX_MATCH_HISTORY_OFFSET = 1000;
const MATCH_BATCH_SIZE = 8;

function profileIconUrl(iconId: number): string {
  return `/api/assets/profile-icon/${iconId}.png`;
}

export class RiotAccountRepository implements AccountRepository {
  private readonly riot = new RiotClient();

  constructor(private readonly dataDragon: DataDragonClient = dataDragonClient) {}

  async getProfile(
    gameName: string,
    tagLine: string,
    region: Region,
  ): Promise<AccountProfile> {
    const account = await this.riot.get(
      regionalHosts[region.value],
      `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
      riotAccountSchema,
    );
    const summoner = await this.getSummoner(account.puuid, region);

    return {
      gameName: account.gameName,
      tagLine: account.tagLine,
      puuid: account.puuid,
      summonerLevel: summoner.summonerLevel,
      region: region.value,
      iconUrl: profileIconUrl(summoner.profileIconId),
    };
  }

  async getRanks(puuid: string, region: Region): Promise<AccountRank[]> {
    const ranks = await this.riot.get(
      platformHosts[region.value],
      `/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`,
      z.array(rankSchema),
    );

    return ranks.map((rank) => ({
      ...rank,
      rankIconUrl: `/api/assets/ranked/${rank.tier.toLowerCase()}.png`,
    }));
  }

  async getMastery(
    puuid: string,
    region: Region,
    top: number,
    locale: string,
  ): Promise<ChampionMastery[]> {
    const masteries = await this.riot.get(
      platformHosts[region.value],
      `/lol/champion-mastery/v4/champion-masteries/by-puuid/${encodeURIComponent(puuid)}`,
      z.array(masterySchema),
    );

    return Promise.all(
      masteries.slice(0, top).map(async (mastery) => {
        const champion = await this.dataDragon.getChampionByNumericId(
          mastery.championId,
          locale,
        );
        return {
          championId: mastery.championId,
          championName: champion.name,
          championImageUrl: `/api/assets/champion/${champion.image.full}`,
          masteryPoints: mastery.championPoints,
        };
      }),
    );
  }

  async getMostPlayed(
    puuid: string,
    region: Region,
    matchCount: number,
    top: number,
    locale: string,
  ): Promise<MostPlayedChampion[]> {
    const { matches } = await this.getPlayerMatches(puuid, region, matchCount);
    return this.summarizeMostPlayed(matches, top, locale);
  }

  async getActivity(puuid: string, region: Region, locale: string): Promise<AccountActivity> {
    const { matches, count } = await this.getPlayerMatches(puuid, region, ACTIVITY_PAGE_SIZE);
    const mostPlayed = await this.summarizeMostPlayed(matches, 4, locale);
    return {
      matches: await this.summarizeRecentMatches(matches, locale, mostPlayed),
      nextStart: count === ACTIVITY_PAGE_SIZE ? count : null,
      mostPlayed,
    };
  }

  async getActivityPage(puuid: string, region: Region, locale: string, start: number): Promise<MatchHistoryPage> {
    const { matches, count } = await this.getPlayerMatches(puuid, region, ACTIVITY_PAGE_SIZE, start);
    const nextStart = start + count;
    return {
      matches: await this.summarizeRecentMatches(matches, locale),
      nextStart: count === ACTIVITY_PAGE_SIZE && nextStart <= MAX_MATCH_HISTORY_OFFSET ? nextStart : null,
    };
  }

  private summarizeRecentMatches(
    history: PlayerMatch[],
    locale: string,
    mostPlayed: MostPlayedChampion[] = [],
  ): Promise<RecentMatch[]> {
    const knownChampions = new Map(mostPlayed.map((champion) => [champion.championId, champion]));
    return Promise.all(history.map(async ({ matchId, info, player, killParticipation }) => {
      const champion = knownChampions.get(player.championId)
        ?? await this.getChampionPortrait(player.championId, locale).catch(() => null);
      const patch = matchItemPatch(info.gameVersion);
      return {
        matchId,
        position: player.teamPosition,
        championName: champion?.championName ?? player.championName ?? String(player.championId),
        championImageUrl: champion?.championImageUrl ?? null,
        win: player.win,
        kills: player.kills,
        largestMultiKill: player.largestMultiKill,
        deaths: player.deaths,
        assists: player.assists,
        farm: playerFarm(player),
        killParticipation,
        itemImageUrls: patch ? matchItemIds(player).map((id) => id > 0 ? itemImageUrl(patch, id) : null) : [],
        queueId: info.queueId,
        durationSeconds: info.gameDuration,
        startedAt: info.gameStartTimestamp,
      };
    }));
  }

  async getMatchDetails(matchId: string, region: Region, locale: string): Promise<MatchDetails> {
    const match = await this.getMatch(regionalHosts[region.value], matchId);
    const patch = matchItemPatch(match.gameVersion) ?? await this.dataDragon.getCurrentPatch();
    const itemNames = await this.dataDragon.getItemNames(locale, patch).catch(() => null);

    const teams = new Map<number, MatchDetails["teams"][number]>();
    const arena = match.participants.some((player) => player.playerSubteamId > 0);
    const players = await Promise.all(match.participants.map(async (player) => {
      const champion = await this.getChampionPortrait(player.championId, locale).catch(() => null);
      const championName = champion?.championName ?? player.championName ?? String(player.championId);
      const items = matchItemIds(player).map((id) => id > 0 ? {
        name: itemNames?.get(String(id)) ?? String(id),
        imageUrl: itemImageUrl(patch, id),
      } : null);
      return {
        teamId: arena ? player.playerSubteamId : player.teamId,
        win: player.win,
        entry: {
          championName,
          championImageUrl: champion?.championImageUrl ?? null,
          playerName: player.riotIdGameName || player.summonerName || championName,
          tagLine: player.riotIdTagline,
          kills: player.kills,
          deaths: player.deaths,
          assists: player.assists,
          damage: player.totalDamageDealtToChampions ?? null,
          gold: player.goldEarned ?? null,
          farm: playerFarm(player),
          items,
        },
      };
    }));

    for (const { teamId, win, entry } of players) {
      let team = teams.get(teamId);
      if (!team) {
        const result = arena ? undefined : match.teams.find((team) => team.teamId === teamId);
        team = { teamId, win: result?.win ?? win, kills: 0, players: [] };
        teams.set(teamId, team);
      }
      team.kills += entry.kills;
      team.players.push(entry);
    }
    return { teams: [...teams.values()].sort((left, right) => left.teamId - right.teamId) };
  }

  private async getMatch(host: string, matchId: string): Promise<MatchInfo> {
    const match = await this.riot.get(
      host,
      `/lol/match/v5/matches/${encodeURIComponent(matchId)}`,
      matchSchema,
      24 * 60 * 60 * 1000,
    );
    return match.info;
  }

  private async getPlayerMatches(puuid: string, region: Region, matchCount: number, start = 0): Promise<PlayerMatchPage> {
    const host = regionalHosts[region.value];
    const matchIds = await this.riot.get(
      host,
      `/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?start=${start}&count=${matchCount}`,
      z.array(z.string()),
    );
    const matches: PlayerMatch[] = [];
    for (let index = 0; index < matchIds.length; index += MATCH_BATCH_SIZE) {
      const batch = await Promise.all(
        matchIds.slice(index, index + MATCH_BATCH_SIZE).map(async (matchId) => {
          const { participants, ...info } = await this.getMatch(host, matchId);
          const player = participants.find((candidate) => candidate.puuid === puuid);
          if (!player) return;

          const arena = participants.some((candidate) => candidate.playerSubteamId > 0);
          const teamId = arena ? player.playerSubteamId : player.teamId;
          const teamKills = teamId > 0
            ? participants.reduce((kills, candidate) =>
              (arena ? candidate.playerSubteamId : candidate.teamId) === teamId ? kills + candidate.kills : kills, 0)
            : 0;
          const killParticipation = teamKills > 0
            ? Math.min(100, Math.round(((player.kills + player.assists) / teamKills) * 100))
            : null;
          return { matchId, info, player, killParticipation };
        }),
      );
      for (const match of batch) {
        if (match) matches.push(match);
      }
    }
    return { matches, count: matchIds.length };
  }

  private summarizeMostPlayed(
    matches: PlayerMatch[],
    top: number,
    locale: string,
  ): Promise<MostPlayedChampion[]> {
    const championCounts = new Map<number, number>();

    for (const { player } of matches) {
      championCounts.set(player.championId, (championCounts.get(player.championId) ?? 0) + 1);
    }

    const topChampions = [...championCounts.entries()]
      .sort((left, right) => right[1] - left[1])
      .slice(0, top);

    return Promise.all(
      topChampions.map(async ([championId, gamesPlayed]) => ({
        ...await this.getChampionPortrait(championId, locale),
        gamesPlayed,
      })),
    );
  }

  private async getChampionPortrait(championId: number, locale: string) {
    const champion = await this.dataDragon.getChampionByNumericId(championId, locale);
    return { championId, championName: champion.name, championImageUrl: `/api/assets/champion/${champion.image.full}` };
  }

  async getChallenger(
    region: Region,
    queue: QueueType,
    count = 5,
  ): Promise<ChallengerEntry[]> {
    const league = await this.riot.get(
      platformHosts[region.value],
      `/lol/league/v4/challengerleagues/by-queue/${encodeURIComponent(queue.value)}`,
      challengerSchema,
    );

    return Promise.all(
      league.entries.slice(0, count).map(async (entry) => {
        const [account, summoner] = await Promise.allSettled([
          this.getAccountByPuuid(entry.puuid, region),
          this.getSummoner(entry.puuid, region),
        ]);
        const identity = account.status === "fulfilled" ? account.value : null;

        return {
          puuid: entry.puuid,
          leaguePoints: entry.leaguePoints,
          wins: entry.wins,
          losses: entry.losses,
          gameName: identity?.gameName ?? null,
          tagLine: identity?.tagLine ?? null,
          riotIdForDisplay: identity
            ? `${identity.gameName}#${identity.tagLine}`
            : "Riot ID no disponible",
          ...(summoner.status === "fulfilled" && {
            iconUrl: profileIconUrl(summoner.value.profileIconId),
          }),
        };
      }),
    );
  }

  private getSummoner(puuid: string, region: Region) {
    return this.riot.get(
      platformHosts[region.value],
      `/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
      summonerSchema,
    );
  }

  private getAccountByPuuid(
    puuid: string,
    region: Region,
  ): Promise<RiotAccount> {
    return this.riot.get(
      regionalHosts[region.value],
      `/riot/account/v1/accounts/by-puuid/${encodeURIComponent(puuid)}`,
      riotAccountSchema,
      15 * 60 * 1000,
    );
  }
}

export const riotAccountRepository = new RiotAccountRepository();

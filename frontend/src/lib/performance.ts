import type { MatchPosition, RecentMatch } from "@wikilol/contracts";

interface Results {
  games: number;
  wins: number;
}

export function winRate(results: Results) {
  return Math.round(100 * results.wins / results.games);
}

function wins(matches: RecentMatch[]) {
  return matches.filter((match) => match.win).length;
}

// Match-V5 lists the newest games first. Never include a paginated history page.
export function summarizePerformance(history: RecentMatch[]) {
  const matches = history.slice(0, 20);
  const games = matches.length;
  if (!games) return null;

  const champions = new Map<string, Results & { name: string; image: string | null }>();
  const roles = new Map<MatchPosition | null, Results & { position: MatchPosition | null }>();
  let kills = 0, deaths = 0, assists = 0;
  let farm = 0, seconds = 0;
  let participation = 0, participationGames = 0;

  for (const match of matches) {
    kills += match.kills;
    deaths += match.deaths;
    assists += match.assists;
    if (match.farm !== null && match.durationSeconds > 0) {
      farm += match.farm;
      seconds += match.durationSeconds;
    }
    if (match.killParticipation !== null) {
      participation += match.killParticipation;
      participationGames++;
    }

    const position = match.position ?? null;
    const role = roles.get(position) ?? { position, games: 0, wins: 0 };
    const champion = champions.get(match.championName) ?? {
      name: match.championName, image: match.championImageUrl, games: 0, wins: 0,
    };
    for (const group of [role, champion]) {
      group.games++;
      if (match.win) group.wins++;
    }
    roles.set(position, role);
    champions.set(champion.name, champion);
  }

  const size = Math.floor(games / 2);
  const trend = size >= 3 ? {
    size,
    points: Math.round(100 * (wins(matches.slice(0, size)) - wins(matches.slice(size, 2 * size))) / size),
  } : null;

  return {
    games,
    wins: wins(matches),
    trend,
    kda: deaths ? (kills + assists) / deaths : null,
    csPerMinute: seconds ? farm * 60 / seconds : null,
    participation: participationGames ? Math.round(participation / participationGames) : null,
    mostPlayed: [...champions.values()].sort((a, b) => b.games - a.games).slice(0, 4),
    champions: [...champions.values()]
      .filter((champion) => champion.wins > 0)
      .sort((a, b) => b.wins - a.wins || a.games - b.games)
      .slice(0, 3),
    roles: [...roles.values()].sort((a, b) => b.games - a.games),
  };
}

export type PerformanceSummary = NonNullable<ReturnType<typeof summarizePerformance>>;

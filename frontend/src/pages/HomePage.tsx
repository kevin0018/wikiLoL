import { useQuery } from "@tanstack/react-query";
import { playerLookupSchema } from "@wikilol/contracts";
import { motion } from "motion/react";
import { Link } from "react-router-dom";
import heroImage from "../assets/images/hero.jpg";
import { ArrowIcon } from "../components/Icons";
import { LadderChampionPicks } from "../components/LadderChampionPicks";
import { PageTransition } from "../components/PageTransition";
import { PlayerSearch } from "../components/PlayerSearch";
import { useI18n } from "../i18n/I18nProvider";
import { api } from "../services/api";

const recentMatchCount = 5;
const ladderRegion = "EUW";

export function HomePage() {
  const { dataDragonLocale, locale, t } = useI18n();
  const ladder = useQuery({
    queryKey: ["challenger", ladderRegion],
    queryFn: () => api.challenger(ladderRegion),
    refetchInterval: (query) =>
      query.state.data?.some(
        (player) => !player.gameName || !player.tagLine,
      )
        ? 30_000
        : false,
  });

  const rankedPlayers = ladder.data?.map((player) => player.puuid).sort() ?? [];
  const recentPicks = useQuery({
    queryKey: ["ladder-recent-picks", ladderRegion, dataDragonLocale, rankedPlayers],
    queryFn: () => api.challengerPicks(rankedPlayers, ladderRegion, dataDragonLocale),
    enabled: rankedPlayers.length > 0,
    retry: false,
  });

  return (
    <PageTransition className="home-page">
      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow">{t("home.eyebrow")}</p>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.52 }}
          >
            {t("home.title.before")}
            <em>{t("home.title.emphasis")}</em>
            {t("home.title.after")}
          </motion.h1>
          <p className="hero-intro">
            {t("home.intro")}
          </p>
          <PlayerSearch />
          <div className="hero-links">
            <Link to="/champions">
              {t("home.openArchive")} <ArrowIcon />
            </Link>
            <span>{t("home.officialData")}</span>
          </div>
        </div>

        <motion.figure
          className="hero-art"
          initial={{
            opacity: 0,
            clipPath: "polygon(48% 0, 52% 0, 48% 100%, 44% 100%)",
          }}
          animate={{
            opacity: 1,
            clipPath: "polygon(12% 0, 100% 0, 88% 100%, 0 100%)",
          }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        >
          <img src={heroImage} alt={t("home.heroAlt")} />
          <figcaption>
            <span>CRONORRUPTURA</span>
            <strong>Ekko</strong>
          </figcaption>
        </motion.figure>
      </section>

      <section className="ladder-section" aria-labelledby="ladder-title">
        <header>
          <div>
            <span className="utility-label">{t("home.ladder.eyebrow")}</span>
            <h2 id="ladder-title">{t("home.ladder.title")}</h2>
          </div>
          <span className="live-marker">Riot API</span>
        </header>

        <ol className="ladder-list" aria-busy={ladder.isPending}>
          {ladder.isPending &&
            Array.from({ length: 5 }, (_, index) => (
              <li className={index === 0 ? "ladder-skeleton ladder-leader" : "ladder-skeleton"} key={index} />
            ))}
          {ladder.isError && (
            <li className="ladder-message">{t("home.ladder.error")}</li>
          )}
          {ladder.isSuccess && !ladder.data.length && (
            <li className="ladder-message">{t("home.ladder.empty")}</li>
          )}
          {ladder.data?.map((player, index) => {
            const picks = recentPicks.data?.[player.puuid];
            const games = player.wins + player.losses;
            const winRate = games ? Math.round((player.wins / games) * 100) : null;
            const lookup = playerLookupSchema.safeParse({
              gameName: player.gameName,
              tagLine: player.tagLine,
              region: ladderRegion,
            });

            return (
              <li className={index === 0 ? "ladder-entry ladder-leader" : "ladder-entry"} key={player.puuid}>
                {index === 0 && (
                  <img className="ladder-crest" src="/api/assets/ranked/challenger.png" alt="" loading="lazy" />
                )}
                <span className="ladder-position">#{index + 1}</span>
                <div className="ladder-player">
                  {player.iconUrl && (
                    <img className="ladder-avatar" src={player.iconUrl} alt="" loading="lazy" />
                  )}
                  {lookup.success ? (
                    <Link
                      className="ladder-identity ladder-profile"
                      to={`/account?${new URLSearchParams(lookup.data)}`}
                      aria-label={t("home.ladder.profileForPlayer", { player: player.riotIdForDisplay })}
                    >
                      <strong>{lookup.data.gameName}</strong>
                      <small>#{lookup.data.tagLine}</small>
                    </Link>
                  ) : (
                    <strong className="ladder-identity">{t("home.ladder.unknownPlayer")}</strong>
                  )}
                </div>
                <div className="ladder-picks">
                  <span className={index === 0 ? "ladder-picks-label" : "sr-only"}>
                    {t("home.ladder.recentPicks", { count: recentMatchCount })}
                  </span>
                  <LadderChampionPicks
                    key={picks?.map(({ championImageUrl }) => championImageUrl).join("|")}
                    champions={picks}
                    loading={recentPicks.isPending}
                  />
                </div>
                <span className="ladder-points">
                  {player.leaguePoints.toLocaleString(locale)} <small>LP</small>
                </span>
                <span className="ladder-winrate">
                  {winRate === null ? "—" : `${winRate}%`}{" "}
                  <small className="ladder-winrate-label">{t("rank.winRate")}</small>
                </span>
                {lookup.success && (
                  <span className="ladder-action" aria-hidden="true">
                    <span>{t("home.ladder.profile")}</span> <ArrowIcon />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </PageTransition>
  );
}

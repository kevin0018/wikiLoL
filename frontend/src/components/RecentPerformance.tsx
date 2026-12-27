import type { AccountProfile, RecentMatch } from "@wikilol/contracts";
import { useId, useState } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { summarizePerformance, winRate, type PerformanceSummary } from "../lib/performance";
import { useActivity } from "../lib/useActivity";
import { ChevronIcon } from "./Icons";

type RecordTotals = { games: number; wins: number };

function RecordLabel({ result }: { result: RecordTotals }) {
  const { t } = useI18n();
  return <>{t("performance.record", { wins: result.wins, losses: result.games - result.wins })}</>;
}

export function RecentForm({ summary, matches }: { summary: PerformanceSummary; matches: RecentMatch[] }) {
  const { locale, t } = useI18n();
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const { games, kda, csPerMinute, participation, trend } = summary;
  const signed = new Intl.NumberFormat(locale, { signDisplay: "exceptZero" });
  const timeline = matches.slice(0, games).reverse();
  const outcomes = timeline.map((match) => t(match.win ? "account.matchWin" : "account.matchLoss"));

  return (
    <section className="recent-form" aria-label={t("performance.compare")}>
      <div className="form-caption">
        <span className="form-sample">{t(games === 1 ? "performance.single" : "performance.sample", { count: games })}</span>
        <span>
          <span className="is-win">{t("performance.wins", { count: summary.wins })}</span>
          {" / "}
          <span className="is-loss">{t("performance.losses", { count: games - summary.wins })}</span>
        </span>
      </div>
      <div className="form-run">
        <div className="form-rate">
          <strong>{winRate(summary)}%</strong>
          <span>{t("rank.winRate")}</span>
        </div>
        <div className="form-trend">
          <div className="form-ribbon" role="img" aria-label={t("performance.timeline", { results: outcomes.join(", ") })}>
            {timeline.map((match, index) => (
              <span
                key={match.matchId}
                className={match.win ? "is-win" : "is-loss"}
                title={`${match.championName} · ${outcomes[index]}`}
              />
            ))}
          </div>
          <div className="form-change" title={t("performance.trend")}>
            {trend ? (
              <>
                <span>{t("performance.window", { count: trend.size })}</span>
                <strong className={trend.points > 0 ? "is-win" : trend.points < 0 ? "is-loss" : ""}>
                  <span className="sr-only">{t("performance.trend")} </span>
                  {t("performance.points", { points: signed.format(trend.points) })}
                </strong>
              </>
            ) : <span>{t("performance.minimum")}</span>}
          </div>
        </div>
      </div>
      <dl className="form-metrics">
        <div><dt>KDA</dt><dd>{kda === null ? t("performance.deathless") : decimal.format(kda)}</dd></div>
        <div><dt>CS/min</dt><dd>{csPerMinute === null ? "—" : decimal.format(csPerMinute)}</dd></div>
        <div>
          <dt>
            <abbr title={t("account.killParticipation")}>{t("account.killParticipationShort")}</abbr>
            <span>{t("account.killParticipation")}</span>
          </dt>
          <dd>{participation === null ? "—" : `${participation}%`}</dd>
        </div>
      </dl>
    </section>
  );
}

function GroupResult({ result }: { result: RecordTotals }) {
  return (
    <>
      <span className="result-bar" aria-hidden="true">
        <span style={{ width: `${winRate(result)}%` }} />
      </span>
      <small><RecordLabel result={result} /></small>
      <strong>{winRate(result)}%</strong>
    </>
  );
}

export function RecentBreakdown({ summary }: { summary: PerformanceSummary }) {
  const { t } = useI18n();
  const [sortByWins, setSortByWins] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const champions = sortByWins ? summary.champions : summary.mostPlayed;
  return (
    <div className="recent-breakdown">
      <button
        type="button"
        className="breakdown-switch"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded(!expanded)}
      >
        {t("performance.breakdown")} <ChevronIcon />
      </button>
      <div className="breakdown-body" id={panelId}>
        <section>
          <span className="utility-label">{t(summary.games === 1 ? "performance.single" : "performance.sample", { count: summary.games })}</span>
          <h2>{t("nav.champions")}</h2>
          <div className="breakdown-sort" role="group" aria-label={t("performance.sort")}>
            <button type="button" aria-pressed={sortByWins} onClick={() => setSortByWins(true)}>{t("performance.best")}</button>
            <button type="button" aria-pressed={!sortByWins} onClick={() => setSortByWins(false)}>{t("account.mostPlayed")}</button>
          </div>
          {!champions.length && <p className="panel-empty">{t("performance.noWins")}</p>}
          <ol>
            {champions.map((champion) => (
              <li key={champion.name}>
                <div className="result-name">
                  {champion.image && <img src={champion.image} alt="" />}
                  <span>{champion.name}<small>{champion.games} {t(champion.games === 1 ? "performance.game" : "common.games")}</small></span>
                </div>
                <GroupResult result={champion} />
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>{t("performance.roles")}</h2>
          <ul>
            {summary.roles.map((role) => (
              <li key={role.position ?? "unknown"}>
                <span>{t(`performance.${role.position ?? "unknown"}`)}</span>
                <GroupResult result={role} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function DossierForm({ profile }: { profile: AccountProfile }) {
  const { t } = useI18n();
  const { activity, retryAfter } = useActivity(profile);
  const matches = activity.data?.matches ?? [];
  const summary = summarizePerformance(matches);
  if (!summary) {
    let status = t("account.matchesEmpty");
    if (activity.isPending) status = t("account.loadingMatches");
    if (activity.isError) status = t("compare.unavailable");
    if (retryAfter) status = t("performance.limited", { seconds: retryAfter });
    return (
      <div className="dossier-form">
        <p className="dossier-status">{status}</p>
        {activity.isError && !retryAfter && (
          <button type="button" className="text-button" onClick={() => void activity.refetch()}>
            {t("common.retry")}
          </button>
        )}
      </div>
    );
  }
  const best = summary.champions[0];
  const role = summary.roles.find((group) => group.position);
  return (
    <div className="dossier-form">
      <RecentForm summary={summary} matches={matches} />
      <dl className="dossier-picks">
        <div>
          <dt>{t("performance.best")}</dt>
          <dd>
            {best?.image && <img src={best.image} alt="" />}
            {best?.name ?? "—"}
            {best && <small><RecordLabel result={best} /></small>}
          </dd>
        </div>
        <div>
          <dt>{t("performance.mainRole")}</dt>
          <dd>
            {role?.position ? t(`performance.${role.position}`) : "—"}
            {role && <small><RecordLabel result={role} /></small>}
          </dd>
        </div>
      </dl>
    </div>
  );
}

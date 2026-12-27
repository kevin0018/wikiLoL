import type { AccountProfile, RecentMatch } from "@wikilol/contracts";
import { useI18n } from "../i18n/I18nProvider";
import { summarizePerformance, winRate, type PerformanceSummary } from "../lib/performance";
import { useActivity } from "../lib/useActivity";

function usePerformanceLabels() {
  const { locale, t } = useI18n();
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const signed = new Intl.NumberFormat(locale, { signDisplay: "exceptZero" });
  const record = ({ wins, games }: { wins: number; games: number }) =>
    t("performance.record", { wins, losses: games - wins });

  function metrics(summary: PerformanceSummary) {
    const { kda, csPerMinute, participation, trend } = summary;
    return [
      { label: "KDA", value: kda === null ? t("performance.deathless") : decimal.format(kda) },
      { label: "CS/min", value: csPerMinute === null ? "—" : decimal.format(csPerMinute) },
      { label: t("account.killParticipation"), value: participation === null ? "—" : `${participation}%` },
      {
        label: t("performance.trend"),
        value: trend ? t("performance.points", { points: signed.format(trend.points) }) : "—",
        note: trend ? t("performance.window", { count: trend.size }) : t("performance.minimum"),
      },
    ];
  }
  return { metrics, record };
}

export function RecentPerformance({ matches }: { matches: RecentMatch[] }) {
  const { t } = useI18n();
  const { metrics, record } = usePerformanceLabels();
  const summary = summarizePerformance(matches);
  if (!summary) return null;

  return (
    <>
      <div className="match-overview">
        <div className="match-overview-rate">
          <strong>{winRate(summary)}%</strong>
          <span>{t("rank.winRate")}</span>
        </div>
        <div className="match-overview-record">
          <p>{t("account.matchRecord", {
            count: summary.games, wins: summary.wins, losses: summary.games - summary.wins,
          })}</p>
          <div className="match-form-chart" aria-hidden="true">
            {matches.slice(0, summary.games).map((match) => (
              <span className={match.win ? "is-win" : "is-loss"} key={match.matchId} />
            ))}
          </div>
        </div>
      </div>
      <dl className="performance-metrics">
        {metrics(summary).map(({ label, value, note }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}{note && <small>{note}</small>}</dd>
          </div>
        ))}
      </dl>
      <div className="performance-groups">
        <section>
          <h3>{t("performance.champions")}</h3>
          {!summary.champions.length && <p className="dossier-status">{t("performance.noWins")}</p>}
          <ol>
            {summary.champions.map((champion) => (
              <li key={champion.name}>
                <span>{champion.image && <img src={champion.image} alt="" />}{champion.name}</span>
                <small>{record(champion)}</small>
                <strong>{winRate(champion)}%</strong>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h3>{t("performance.roles")}</h3>
          <ul>
            {summary.roles.map((role) => (
              <li key={role.position ?? "unknown"}>
                <span>{t(`performance.${role.position ?? "unknown"}`)}</span>
                <small>{record(role)}</small>
                <strong>{winRate(role)}%</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function useComparisonColumn(profile: AccountProfile) {
  const { t } = useI18n();
  const { metrics, record } = usePerformanceLabels();
  const { activity, retryAfter } = useActivity(profile);
  const summary = summarizePerformance(activity.data?.matches ?? []);
  const best = summary?.champions[0];
  const role = summary?.roles.find((group) => group.position);
  const rows = summary ? [
    { label: t("rank.winRate"), value: `${winRate(summary)}%`, note: record(summary) },
    ...metrics(summary),
    {
      label: t("performance.mainRole"),
      value: role?.position ? t(`performance.${role.position}`) : "—",
      note: role && record(role),
    },
    { label: t("performance.best"), value: best?.name ?? "—", note: best && record(best) },
  ] : [];
  let status = t("account.matchesEmpty");
  if (activity.isPending) status = t("account.loadingMatches");
  if (activity.isError) status = t("compare.unavailable");
  if (retryAfter) status = t("performance.limited", { seconds: retryAfter });
  return {
    rows,
    header: (
      <>
        {profile.gameName}#{profile.tagLine} · {profile.region}
        <small>{summary ? t("performance.sample", { count: summary.games }) : status}</small>
        {activity.isError && !retryAfter && (
          <button type="button" className="text-button" onClick={() => void activity.refetch()}>
            {t("common.retry")}
          </button>
        )}
      </>
    ),
  };
}

export function PerformanceComparison({ left, right }: { left: AccountProfile; right: AccountProfile }) {
  const { t } = useI18n();
  const first = useComparisonColumn(left);
  const second = useComparisonColumn(right);
  const rows = first.rows.length ? first.rows : second.rows;
  return (
    <table className="performance-comparison">
      <caption>{t("performance.compare")}</caption>
      <thead>
        <tr>
          <th scope="col">{first.header}</th>
          <th scope="col">{t("performance.metric")}</th>
          <th scope="col">{second.header}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label }, index) => (
          <tr key={label}>
            <td>{first.rows[index]?.value ?? "—"}<small>{first.rows[index]?.note}</small></td>
            <th scope="row">{label}</th>
            <td>{second.rows[index]?.value ?? "—"}<small>{second.rows[index]?.note}</small></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

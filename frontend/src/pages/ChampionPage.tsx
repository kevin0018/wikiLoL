import { useQuery } from "@tanstack/react-query";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { ChampionLoreBook } from "../components/ChampionLoreBook";
import { ArrowIcon } from "../components/Icons";
import { SkinGallery } from "../components/SkinGallery";
import { PageTransition } from "../components/PageTransition";
import { ErrorState, LoadingState } from "../components/States";
import { useI18n, type TranslationKey } from "../i18n/I18nProvider";
import { api } from "../services/api";

export function ChampionPage() {
  const { dataDragonLocale, t } = useI18n();
  const { championId = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const cameFromChampionArchive =
    typeof location.state === "object" &&
    location.state !== null &&
    "fromChampionArchive" in location.state &&
    location.state.fromChampionArchive === true;
  const champion = useQuery({
    queryKey: ["champion", championId, dataDragonLocale],
    queryFn: () => api.champion(championId, dataDragonLocale),
    enabled: Boolean(championId),
  });
  if (champion.isPending) {
    return (
      <PageTransition className="champion-page">
        <LoadingState label={t("champion.loading")} />
      </PageTransition>
    );
  }

  if (champion.isError) {
    return (
      <PageTransition className="champion-page">
        <ErrorState
          title={t("champion.error")}
          retry={() => void champion.refetch()}
        />
      </PageTransition>
    );
  }

  const data = champion.data;
  const classic = data.classicNotes !== undefined;
  const hasStory = Boolean(data.lore || data.classicNotes?.length);

  return (
    <PageTransition className="champion-page">
      <div className="champion-context">
        <Link
          className="back-link"
          to={classic ? "/champions?era=classic" : "/champions"}
          onClick={(event) => {
            if (cameFromChampionArchive && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
              event.preventDefault();
              navigate(-1);
            }
          }}
        >
          <ArrowIcon /> {t("champion.back")}
        </Link>
        <span className="champion-era">{t(classic ? "champions.classic" : "champions.current")}</span>
      </div>

      <div className="champion-detail-layout">
        <header className="champion-profile">
          <div className="champion-emblem">
            <img
              src={data.imageUrl}
              alt={t("champion.portraitAlt", { name: data.name })}
            />
          </div>
          <div className="champion-heading">
            <p className="eyebrow">
              {data.roles
                .map((role) =>
                  t(`common.role.${role}` as TranslationKey),
                )
                .join(" / ")}
            </p>
            <h1 className={data.name.length > 8 ? "long-name" : undefined}>{data.name}</h1>
            <p className="champion-title">{data.title}</p>
          </div>
        </header>

        <SkinGallery key={data.id} championId={data.id} championName={data.name} skins={data.skins} />

        {hasStory && (
          <section className="champion-lore">
            {data.lore && (classic ? (
              <ChampionLoreBook
                key={data.id}
                name={data.name}
                lore={data.lore}
                illustrationUrl={data.skins[0]?.imageUrl ?? data.imageUrl}
              />
            ) : (
              <div>
                <h2 className="utility-label">{t("champion.lore")}</h2>
                <p>{data.lore}</p>
              </div>
            ))}
            {Boolean(data.classicNotes?.length) && (
              <div>
                <h2 className="utility-label">{t("champion.classicNotes")}</h2>
                <ul>{data.classicNotes?.map((note, index) => <li key={index}>{note}</li>)}</ul>
              </div>
            )}
          </section>
        )}
      </div>
    </PageTransition>
  );
}

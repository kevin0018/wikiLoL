import { useQuery } from "@tanstack/react-query";
import type { ChampionDetail } from "@wikilol/contracts";
import { useState } from "react";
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

      <ChampionContent key={data.id} data={data} />
    </PageTransition>
  );
}

function storyText(text: string) {
  return text.normalize()
    .replace(/<br\s*\/?\s*>|<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&")
    .trim();
}

function comparableStory(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function ChampionContent({ data }: { data: ChampionDetail }) {
  const { t } = useI18n();
  const [displayedUrl, setDisplayedUrl] = useState<string>();
  const displayed = data.skins.find((skin) => skin.imageUrl === displayedUrl);
  const skin = displayed ?? data.skins[0];
  const biography = storyText(data.lore);
  const description = storyText(skin?.description ?? "");
  const specific = description && comparableStory(description) !== comparableStory(biography);
  const text = skin && (specific ? description : biography);
  const shown = comparableStory(text ?? "");
  const hasSeparateStory = Boolean(biography && (!skin || specific));
  const notes = (data.classicNotes ?? []).map(storyText).filter((note) => comparableStory(note) !== shown);
  const showNotes = notes.length > 0 && comparableStory(notes.join(" ")) !== shown;
  const heading = (
    <header className="champion-heading">
      <p className="eyebrow">
        {data.roles.map((role) => t(`common.role.${role}` as TranslationKey)).join(" / ")}
      </p>
      <h1 className={data.name.length > 8 ? "long-name" : undefined}>{data.name}</h1>
      <p className="champion-title">{data.title}</p>
    </header>
  );

  return (
    <>
      {skin ? (
        <SkinGallery
          championId={data.id}
          championName={data.name}
          skins={data.skins}
          displayed={displayed}
          onDisplay={setDisplayedUrl}
        >
          {heading}
          {text && (
            <div className="skin-description" key={skin.imageUrl}>
              {!specific && <span className="utility-label">{t("champion.archiveLore")}</span>}
              <p>{text}</p>
            </div>
          )}
        </SkinGallery>
      ) : heading}
      {(hasSeparateStory || showNotes || !skin) && (
        <div className="champion-story">
          <img className="champion-emblem" src={data.imageUrl} alt={t("champion.portraitAlt", { name: data.name })} />
          <section className="champion-lore">
            {hasSeparateStory && (skin || data.classicNotes ? (
              <ChampionLoreBook
                name={data.name}
                lore={biography}
                illustrationUrl={data.skins[0]?.imageUrl ?? data.imageUrl}
              />
            ) : (
              <div>
                <h2 className="utility-label">{t("champion.lore")}</h2>
                <p>{biography}</p>
              </div>
            ))}
            {showNotes && (
              <div>
                <h2 className="utility-label">{t("champion.classicNotes")}</h2>
                <ul>{notes.map((note, index) => <li key={index}>{note}</li>)}</ul>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

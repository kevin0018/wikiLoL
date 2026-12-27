import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { ChevronIcon, CloseIcon } from "./Icons";

type Volume = { name: string; era: string };
type PrintedPage = { end: number; text: string };
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

export function ChampionLoreBook({ name, era, epithet, lore, illustrationUrl }: Volume & {
  epithet: string;
  lore: string;
  illustrationUrl: string;
}) {
  const { t } = useI18n();
  const volume = { name, era };
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const coverRef = useRef<HTMLButtonElement>(null);
  const spreadRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const probeTitleRef = useRef<HTMLHeadingElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  // Anchor the reading position to the first word on the spread across reflows.
  const [position, setPosition] = useState(-1);
  const [layout, setLayout] = useState<{ pages: PrintedPage[]; spread: number }>();
  const [turn, setTurn] = useState<{ previous: number; direction: number; closing?: boolean } | null>(null);
  const [introLeaves, setIntroLeaves] = useState(0);
  const searching = introLeaves > 0;
  const opening = turn?.previous === -1;
  const busy = Boolean(turn) || searching;
  const showChapter = !opening && introLeaves < 2;
  const history = (["launch", "worlds", "runes", "rift"] as const).map((entry): PageContent => ({
    title: t(`champion.bookHistory.${entry}.title`),
    text: t(`champion.bookHistory.${entry}.text`),
    number: 0,
  }));
  const introSpread = searching ? 2 : 0;
  const spread = layout?.spread ?? 1;
  const pages = layout?.pages ?? [];
  const total = pages.length + 1;
  const page = pages.findIndex(({ end }) => end > position);
  const reading = position >= 0;
  const first = reading ? Math.floor((page < 0 ? pages.length : page) / spread) * spread : -1;
  const ready = Boolean(layout);

  useLayoutEffect(() => {
    const probe = probeRef.current;
    const heading = probeTitleRef.current;
    const copy = probe?.parentElement;
    if (!open || !probe || !heading || !copy) return;
    let previousSize = "";
    const measure = () => {
      if (!copy.clientHeight || !copy.clientWidth) return;
      const style = getComputedStyle(probe);
      const spread = Number(style.getPropertyValue("--book-spread-size")) || 1;
      const size = [style.width, style.height, style.fontSize, style.lineHeight, spread].join("/");
      if (previousSize === size) return;
      previousSize = size;
      setLayout({
        pages: paginate(lore, probe, heading),
        spread,
      });
      // Font loading can change page breaks while the cover is still opening.
      setTurn((current) => current?.previous === -1 || current?.closing ? current : null);
    };
    const updateFonts = () => {
      previousSize = "";
      measure();
    };
    measure();
    document.fonts?.addEventListener("loadingdone", updateFonts);
    const observer = new ResizeObserver(measure);
    observer.observe(copy);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", updateFonts);
    };
  }, [lore, name, epithet, open]);

  useEffect(() => {
    if (!open || !ready) return;
    const target = reading ? spreadRef : coverRef;
    target.current?.focus({ preventScroll: true });
  }, [open, ready, reading]);

  useEffect(() => {
    if (!busy) return;
    const motion = window.matchMedia(reducedMotionQuery);
    const stop = () => {
      if (!motion.matches) return;
      if (turn?.closing) setPosition(-1);
      setTurn(null);
      setIntroLeaves(0);
    };
    motion.addEventListener("change", stop);
    return () => motion.removeEventListener("change", stop);
  }, [busy, turn]);

  function goTo(next: number) {
    if (!layout || busy || next >= total || next === first) return;
    const target = next < 0 ? -1 : next;
    const reduceMotion = window.matchMedia?.(reducedMotionQuery).matches ?? true;
    if (!reduceMotion && target < 0) {
      setTurn({ previous: first, direction: -1, closing: true });
      return;
    }
    setTurn(reduceMotion ? null : { previous: first, direction: target > first ? 1 : -1 });
    setPosition(target <= 0 ? target : pages[target - 1]!.end);
  }

  function finishTurn() {
    if (searching) {
      setIntroLeaves((remaining) => remaining - 1);
      return;
    }
    if (turn?.closing) setPosition(-1);
    if (turn?.previous === -1) setIntroLeaves(2);
    setTurn(null);
  }

  function getPage(index: number): PageContent {
    const content = { text: pages[index]?.text, number: index + 1 };
    if (index > pages.length) return { ...content, endpaper: name };
    if (index === pages.length) return { ...content, illustration: { url: illustrationUrl, name } };
    if (index === 0) return { ...content, title: name, epithet };
    return content;
  }

  // Reversing a single leaf lays the destination over the current page.
  const underLeaf = spread === 1 && turn?.direction === -1 ? turn.previous : first;
  const last = Math.min(first + spread, total);
  const range = first < 0 ? "" : t(first + 1 === last ? "champion.bookSinglePage" : "champion.bookPageRange", {
    first: first + 1,
    last,
    total,
  });
  const board = turn && (turn.previous < 0 || turn.closing);
  const turningPage = turn && !board
    ? turn.previous + (turn.direction > 0 ? spread - 1 : 0)
    : -1;
  const reversePage = turn?.direction === -1 ? last - 1 : first;
  const restingPage = turn && !board && spread > 1
    ? turn.previous + (turn.direction < 0 ? spread - 1 : 0)
    : -1;

  // The bookmark straddles the binding, below the turning leaf and above the first page.
  const showRibbon = !board && !searching && (underLeaf === 0 || restingPage === 0);

  return (
    <div className="champion-archive-lore">
      <button
        type="button"
        className="lore-book-trigger"
        ref={triggerRef}
        aria-haspopup="dialog"
        onClick={() => {
          setPosition(-1);
          setTurn(null);
          dialogRef.current?.showModal();
          setOpen(true);
        }}
      >
        <span className="lore-book-mini" aria-hidden="true">
          <CoverArt {...volume} />
        </span>
        <span>
          {t("champion.archiveLore")}
          <span className="utility-label">{t("champion.openBook")}</span>
        </span>
        <ChevronIcon />
      </button>

      <dialog
        className="lore-book"
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => {
          setOpen(false);
          setTurn(null);
          setIntroLeaves(0);
          triggerRef.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        onKeyDown={(event) => {
          if (!reading || event.altKey || event.ctrlKey || event.metaKey) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          goTo(first + (event.key === "ArrowLeft" ? -spread : spread));
        }}
      >
        <div className={`lore-book-frame ${first < 0 ? "is-closed" : ""} ${board ? "is-moving-board" : ""} ${turn?.closing ? "is-closing" : ""}`}>
          <h2 id={titleId} className="sr-only">{t("champion.archiveLore")} · {name}</h2>
          <div className="lore-book-stage" onClick={(event) => {
            if (first < 0 && event.target === event.currentTarget) dialogRef.current?.close();
          }}>
            <div className="lore-book-page lore-book-probe" aria-hidden="true">
              <div className="lore-book-copy">
                <h3 ref={probeTitleRef} className="lore-book-page-title">
                  <ChapterTitle title={name} epithet={epithet} />
                </h3>
                <div ref={probeRef} className="lore-book-print" />
              </div>
            </div>

            {first < 0 ? (
              <button className="lore-book-cover" type="button" ref={coverRef} disabled={!ready} onClick={() => goTo(0)}>
                <BookCover {...volume} />
                <span className="lore-book-open-label">{t("champion.openBook")} <ChevronIcon /></span>
              </button>
            ) : (
              <div
                className="lore-book-spread"
                ref={spreadRef}
                tabIndex={-1}
                role="region"
                aria-label={range}
                aria-busy={busy || undefined}
                onTouchStart={({ touches }) => {
                  const finger = touches[0];
                  swipe.current = !busy && touches.length === 1 && finger
                    ? { x: finger.clientX, y: finger.clientY } : null;
                }}
                onTouchCancel={() => { swipe.current = null; }}
                onTouchEnd={({ changedTouches }) => {
                  const start = swipe.current;
                  swipe.current = null;
                  const end = changedTouches[0];
                  if (!start || !end || window.getSelection()?.isCollapsed === false) return;
                  const dx = end.clientX - start.x;
                  if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(end.clientY - start.y) * 1.5) {
                    goTo(first + (dx < 0 ? spread : -spread));
                  }
                }}
              >
                {Array.from({ length: spread }, (_, index) => (
                  <BookStack
                    key={index}
                    page={showChapter ? getPage(underLeaf + index) : history[introSpread + index]!}
                    right={index === 1}
                  />
                ))}
              </div>
            )}

            {board && spread > 1 && <BookStack page={showChapter ? getPage(1) : history[1]!} right moving />}

            {(restingPage >= 0 || (searching && spread > 1)) && (
              <div aria-hidden="true" className={`lore-book-resting ${turn?.direction === -1 ? "is-right" : ""}`}>
                <BookPage {...(searching ? history[introLeaves === 2 ? 0 : 2]! : getPage(restingPage))} />
              </div>
            )}

            {showRibbon && <span className="lore-book-ribbon" aria-hidden="true" />}

            {board ? (
              <div
                aria-hidden="true"
                className="lore-book-board"
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) finishTurn();
                }}
              >
                <BookCover {...volume} />
                <div className="lore-book-board-lining">
                  {spread > 1 && <BookPage {...(showChapter ? getPage(0) : history[0]!)} />}
                </div>
              </div>
            ) : busy ? (
              <TurningLeaf
                key={searching ? `intro:${introLeaves}` : `${turn?.previous}:${first}:${spread}`}
                front={searching ? history[(introLeaves === 2 ? 0 : 2) + spread - 1]! : getPage(turningPage)}
                back={introLeaves === 2 ? history[2]! : getPage(reversePage)}
                single={spread === 1}
                reverse={turn?.direction === -1}
                speed={searching ? 3 : 1}
                onFinish={finishTurn}
              />
            ) : null}
          </div>

          {first >= 0 && (
            <nav className="lore-book-nav" aria-label={t("champion.archiveLore")}>
              <button type="button" aria-disabled={busy} onClick={() => goTo(first - spread)}>
                <ChevronIcon /> {t(first === 0 ? "champion.bookCover" : "champion.bookPrevious")}
              </button>
              <span role="status">{opening || searching ? "" : range}</span>
              <button type="button" aria-disabled={busy || first + spread >= total} onClick={() => goTo(first + spread)}>
                {t("champion.bookNext")} <ChevronIcon />
              </button>
            </nav>
          )}
          <button type="button" className="lore-book-close" onClick={() => dialogRef.current?.close()}>
            <CloseIcon /> {t("champion.bookClose")}
          </button>
        </div>
      </dialog>
    </div>
  );
}

function BookCover(volume: Volume) {
  return (
    <>
      <span className="lore-book-binding" aria-hidden="true">
        <span className="lore-book-back-cover" />
        <span className="lore-book-edge is-fore-edge" />
        <span className="lore-book-edge is-tail" />
      </span>
      <CoverArt {...volume} />
    </>
  );
}

function CoverArt({ name, era }: Volume) {
  return (
    <span className="lore-book-board-face">
      <span className="lore-book-monogram" aria-hidden="true">{name[0]}</span>
      <span className="lore-book-imprint">
        <span className={name.length > 9 ? "long-name" : undefined}>{name}</span>
        <span className="lore-book-edition">{era}</span>
      </span>
    </span>
  );
}

function PrinterMark() {
  return (
    <svg className="lore-book-mark" viewBox="0 0 160 24" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M1 12h51l9 4h7L54 8h12l9 4m84 0h-51l-9 4h-7l14-8H94l-9 4" />
      <path d="M80 1l2.5 8.5L88 12l-5.5 2.5L80 23l-2.5-8.5L72 12l5.5-2.5z" fill="currentColor" />
    </svg>
  );
}

function ChapterTitle({ title, epithet }: { title: string; epithet: string | undefined }) {
  return (
    <>
      {title}
      {epithet && <em>{epithet}</em>}
      <PrinterMark />
    </>
  );
}

type PageContent = {
  text: string | undefined;
  number: number;
  title?: string;
  epithet?: string;
  endpaper?: string;
  illustration?: { url: string; name: string };
};

function BookStack({ page, right, moving = false }: {
  page: PageContent;
  right: boolean;
  moving?: boolean;
}) {
  return (
    <div className={`lore-book-stack ${right ? "is-right" : ""} ${moving ? "is-moving" : ""}`} aria-hidden={moving || page.number === 0 || undefined}>
      <BookPage {...page} />
    </div>
  );
}

function BookPlate({ url, name }: { url: string; name: string }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  return (
    <figure className="lore-book-plate">
      {failed
        ? <span>{t("champion.skinUnavailable")}</span>
        : <img src={url} alt={name} decoding="async" onError={() => setFailed(true)} />}
      <figcaption><PrinterMark />{name}</figcaption>
    </figure>
  );
}

function BookPage({ text, number, title, epithet, endpaper, illustration }: PageContent) {
  return (
    <div className="lore-book-page">
      {endpaper ? (
        <div className="lore-book-endpaper" aria-hidden="true">{endpaper[0]}<PrinterMark /></div>
      ) : illustration ? (
        <BookPlate {...illustration} />
      ) : (
        <div className="lore-book-copy">
          {title && (
            <h3 className="lore-book-page-title">
              <ChapterTitle title={title} epithet={epithet} />
            </h3>
          )}
          <div className="lore-book-print">{text}</div>
        </div>
      )}
      {number > 0 && (text || illustration) && <span className="lore-book-folio" aria-hidden="true">{number}</span>}
    </div>
  );
}

const leafSections = 16;
const leafDuration = 660;

function TurningLeaf({ front, back, single, reverse, speed, onFinish }: {
  single: boolean;
  front: PageContent;
  back: PageContent;
  reverse: boolean;
  speed: number;
  onFinish: () => void;
}) {
  const leafRef = useRef<HTMLDivElement>(null);
  // On a single page the spine stays on the left even when going backwards.
  const turnFromLeftPage = reverse && !single;
  const visibleFace = single && reverse ? back : front;

  useLayoutEffect(() => {
    const leaf = leafRef.current;
    if (!leaf) return;
    const width = parseFloat(getComputedStyle(leaf).width);
    const sectionWidth = width / leafSections;
    leaf.style.setProperty("--leaf-width", `${width}px`);
    leaf.style.setProperty("--leaf-section-width", `${sectionWidth}px`);
    const direction = turnFromLeftPage ? -1 : 1;
    const sections = Array.from(leaf.children) as HTMLElement[];
    let frame = 0;
    let start: number | undefined;

    const render = (time: number) => {
      const progress = single ? (reverse ? 1 - time : time) * 0.6 : time;
      const sweep = progress * progress * (3 - 2 * progress);
      const curl = 1.25 * Math.sin(Math.PI * progress);
      leaf.style.setProperty("--cast-shadow", String(0.24 * Math.sin(Math.PI * time)));
      let x = 0;
      let depth = 0;

      sections.forEach((section, index) => {
        const across = (index + 0.5) / leafSections;
        const angle = Math.PI * sweep + curl * (across - 0.42);
        const lift = Math.max(0, depth);
        section.style.transform = `translate3d(${direction * x}px, 0, ${lift}px) rotateY(${-direction * angle}rad)`;
        section.style.setProperty("--leaf-shade", String(Math.max(0, Math.sin(angle)) * Math.sin(Math.PI * progress) * 0.29));
        x += sectionWidth * Math.cos(angle);
        depth += sectionWidth * Math.sin(angle);
      });
    };

    function tick(now: number) {
      start ??= now;
      const progress = Math.min(((now - start) * speed) / leafDuration, 1);
      render(progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else onFinish();
    }

    render(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onFinish, turnFromLeftPage, reverse, single, speed]);

  return (
    <div className={`lore-book-leaf ${turnFromLeftPage ? "is-back" : ""}`} ref={leafRef} aria-hidden="true">
      {Array.from({ length: leafSections }, (_, index) => {
        const frontIndex = turnFromLeftPage ? leafSections - index - 1 : index;
        const backIndex = leafSections - frontIndex - 1;
        return (
          <div className="lore-book-leaf-section" key={index}>
            <div className="lore-book-leaf-face">
              <div className="lore-book-leaf-page" style={{ left: `calc(${-frontIndex} * var(--leaf-section-width))` }}>
                <BookPage {...visibleFace} />
              </div>
            </div>
            {!single && (
              <div className="lore-book-leaf-face is-back">
                <div className="lore-book-leaf-page" style={{ left: `calc(${-backIndex} * var(--leaf-section-width))` }}>
                  <BookPage {...back} />
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function paginate(lore: string, probe: HTMLDivElement, heading: HTMLHeadingElement): PrintedPage[] {
  const words = lore.match(/\S+\s*/gu) ?? [];
  const breaks = [0];
  const pageText = (start: number, end: number) => words.slice(start, end).join("").trimEnd();
  const fits = (start: number, end: number) => {
    heading.hidden = start !== 0;
    probe.textContent = pageText(start, end);
    return probe.scrollHeight <= probe.clientHeight;
  };

  for (let start = 0; start < words.length;) {
    let shortest = start + 1;
    let longest = words.length;
    let end = shortest;

    while (shortest <= longest) {
      const candidate = Math.floor((shortest + longest) / 2);
      if (fits(start, candidate)) {
        end = candidate;
        shortest = candidate + 1;
      } else {
        longest = candidate - 1;
      }
    }

    breaks.push(end);
    start = end;
  }

  if (breaks.length >= 3) {
    const penultimate = breaks.at(-3)!;
    const last = breaks.at(-2)!;
    const end = words.length;
    const precedingWords = last - penultimate;
    const remainingWords = end - last;

    // Rebalance short endings without changing the total page count or overflowing either page.
    if (remainingWords < precedingWords / 3) {
      const middle = penultimate + Math.ceil((end - penultimate) / 2);
      const target = penultimate + Math.ceil((end - penultimate) * 0.62);
      const paragraphs: number[] = [];
      const sentences: number[] = [];
      for (let split = target; split >= middle; split--) {
        const word = words[split - 1]!;
        if (/\n\s*\n/u.test(word)) paragraphs.push(split);
        else if (/[.!?…]['"»”]?\s+$/u.test(word)) sentences.push(split);
      }
      const split = [...paragraphs, ...sentences, target]
        .find((candidate) => fits(penultimate, candidate) && fits(candidate, end));
      if (split !== undefined) breaks[breaks.length - 2] = split;
    }
  }

  probe.textContent = "";
  heading.hidden = false;
  return breaks.slice(1).map((end, index) => ({
    end,
    text: pageText(breaks[index]!, end),
  }));
}

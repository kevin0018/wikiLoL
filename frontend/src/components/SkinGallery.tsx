import type { ChampionSkin } from "@wikilol/contracts";
import { useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { ChevronIcon, CloseIcon, DownloadIcon, ExpandIcon, ThumbnailsIcon } from "./Icons";

interface GalleryProps {
  championId: string;
  championName: string;
  skins: ChampionSkin[];
}

export function SkinGallery({ championId, championName, skins, children, displayed, onDisplay }: GalleryProps & {
  children: ReactNode;
  displayed: ChampionSkin | undefined;
  onDisplay: (imageUrl: string) => void;
}) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const expandRef = useRef<HTMLButtonElement>(null);
  const activeIndex = Math.min(index, skins.length - 1);
  const activeSkin = skins[activeIndex];
  if (!activeSkin) return null;
  const caption = displayed ?? activeSkin;

  function move(direction: number) {
    setIndex((current) => (Math.min(current, skins.length - 1) + direction + skins.length) % skins.length);
  }

  function navigate(event: KeyboardEvent) {
    if (skins.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof Element && event.target.closest(".skin-description")) return;
    switch (event.key) {
      case "ArrowLeft": move(-1); break;
      case "ArrowRight": move(1); break;
      case "Home": setIndex(0); break;
      case "End": setIndex(skins.length - 1); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <section className="skins-section" aria-label={t("champion.skins")} onKeyDown={navigate}>
      <SkinStage move={move}>
        <div className="skin-canvas">
          <SkinArtwork
            skin={activeSkin}
            championName={championName}
            panoramic
            onSourceChange={() => onDisplay(activeSkin.imageUrl)}
          />
        </div>
        <div className="skin-copy">{children}</div>
        <div className="skin-gallery-caption">
          <div className="skin-legend">
            <span className="utility-label">{t("champion.skins")}</span>
            <SkinTitle skins={skins} skin={caption} announce={!viewerOpen} />
          </div>
          <SkinNavigation index={activeIndex} total={skins.length} move={move} />
          <button
            className="skin-expand"
            type="button"
            ref={expandRef}
            aria-haspopup="dialog"
            aria-label={t("champion.expand", { skin: activeSkin.name })}
            title={t("champion.expandShort")}
            onClick={() => setViewerOpen(true)}
          >
            <ExpandIcon />
            <span>{t("champion.expandShort")}</span>
          </button>
        </div>
      </SkinStage>
      {skins.length > 1 && <SkinFilmstrip skins={skins} index={activeIndex} select={setIndex} />}

      {viewerOpen && (
        <SkinViewer
          championId={championId}
          championName={championName}
          skins={skins}
          index={activeIndex}
          select={setIndex}
          move={move}
          onClose={() => {
            setViewerOpen(false);
            const expand = expandRef.current;
            const retry = expand?.closest(".skin-stage")?.querySelector<HTMLButtonElement>(".skin-artwork-error button");
            (retry ?? expand)?.focus({ preventScroll: true });
          }}
        />
      )}
    </section>
  );
}

function SkinTitle({ skins, skin, announce = true }: {
  skins: ChampionSkin[];
  skin: ChampionSkin;
  announce?: boolean;
}) {
  // Stack the other titles invisibly so wrapping never shifts the controls.
  return (
    <div className="skin-title">
      <h2 aria-live={announce ? "polite" : "off"}>{skin.name}</h2>
      {skins.map((item) => item.num !== skin.num && (
        <span key={item.num} aria-hidden="true">{item.name}</span>
      ))}
    </div>
  );
}

function SkinStage({ children, move, onBackdropClick }: {
  children: ReactNode;
  move: (direction: number) => void;
  onBackdropClick?: () => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  return (
    <div
      className={onBackdropClick ? "skin-viewer-stage" : "skin-stage"}
      onClick={(event) => {
        if (event.target === event.currentTarget) onBackdropClick?.();
      }}
      onPointerDown={() => { swiped.current = false; }}
      onTouchStart={({ touches }) => {
        swiped.current = false;
        const finger = touches[0];
        start.current = touches.length === 1 && finger ? { x: finger.clientX, y: finger.clientY } : null;
      }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={({ changedTouches }) => {
        const from = start.current;
        start.current = null;
        const end = changedTouches[0];
        if (!from || !end) return;
        const dx = end.clientX - from.x;
        const dy = end.clientY - from.y;
        if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swiped.current = true;
          move(dx < 0 ? 1 : -1);
        }
      }}
      onClickCapture={(event) => {
        if (swiped.current && event.detail > 0) event.stopPropagation();
        swiped.current = false;
      }}
    >
      {children}
    </div>
  );
}

function SkinViewer({ championId, championName, skins, index, select, move, onClose }: GalleryProps & {
  index: number;
  select: (index: number) => void;
  move: (direction: number) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [loadedAsset, setLoadedAsset] = useState<{ imageUrl: string; downloadUrl: string | null }>();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function dismiss() {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.dataset.closing) return;
    dialog.dataset.closing = "true";
    const finish = () => {
      if (!dialog.open) return;
      dialog.close();
      onClose();
    };
    // Keep focus trapped until the fade ends. Reduced motion closes immediately.
    const fade = dialog.getAnimations?.().find(
      (animation) => "transitionProperty" in animation && animation.transitionProperty === "opacity",
    );
    if (fade) void fade.finished.then(finish, finish);
    else finish();
  }

  const skin = skins[index];
  if (!skin) return null;
  const downloadUrl = loadedAsset?.imageUrl === skin.imageUrl ? loadedAsset.downloadUrl : null;
  const displayed = loadedAsset?.downloadUrl
    ? skins.find((item) => item.imageUrl === loadedAsset.imageUrl)
    : undefined;

  return (
    <dialog
      ref={dialogRef}
      className="skin-viewer"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <SkinStage move={move} onBackdropClick={dismiss}>
        <SkinArtwork
          skin={skin}
          championName={championName}
          onSourceChange={(downloadUrl) => setLoadedAsset({ imageUrl: skin.imageUrl, downloadUrl })}
        />
      </SkinStage>
      <div className="skin-viewer-actions">
        {skins.length > 1 && (
          <button
            className="skin-viewer-action"
            type="button"
            aria-label={t("champion.viewerSelect")}
            title={t("champion.viewerSelect")}
            aria-expanded={showThumbnails}
            onClick={() => setShowThumbnails((visible) => !visible)}
          >
            <ThumbnailsIcon />
          </button>
        )}
        <a
          className="skin-viewer-action"
          role="link"
          tabIndex={downloadUrl ? 0 : -1}
          aria-disabled={!downloadUrl || undefined}
          href={downloadUrl ?? undefined}
          download={`${championId}-${skin.num}.jpg`}
          aria-label={t("champion.download")}
          title={t("champion.download")}
        >
          <DownloadIcon />
        </a>
        <button
          className="skin-viewer-action"
          type="button"
          ref={closeRef}
          aria-label={t("champion.close")}
          title={t("champion.close")}
          onClick={dismiss}
        >
          <CloseIcon />
        </button>
      </div>
      <div className="skin-viewer-caption">
        <div className="skin-viewer-label">
          <span className="utility-label">{championName}</span>
          <h2 id={titleId} aria-live="polite">{(displayed ?? skin).name}</h2>
        </div>
        <SkinNavigation index={index} total={skins.length} move={move} />
        {showThumbnails && skins.length > 1 && <SkinFilmstrip skins={skins} index={index} select={select} viewer />}
      </div>
    </dialog>
  );
}

function SkinNavigation({ index, total, move }: { index: number; total: number; move: (direction: number) => void }) {
  const { t } = useI18n();
  if (total < 2) return null;
  return (
    <div className="skin-gallery-controls">
      <button className="skin-prev" type="button" aria-label={t("champion.previous")} onClick={() => move(-1)}>
        <ChevronIcon />
      </button>
      <span className="skin-position">
        <span className="sr-only">{t("champion.skinPosition", { current: index + 1, total })}</span>
        <strong aria-hidden="true">{String(index + 1).padStart(2, "0")}</strong>
        <span aria-hidden="true">/</span>
        <span aria-hidden="true">{String(total).padStart(2, "0")}</span>
      </span>
      <button className="skin-next" type="button" aria-label={t("champion.next")} onClick={() => move(1)}>
        <ChevronIcon />
      </button>
    </div>
  );
}

interface ArtworkLayer {
  id: number;
  imageUrl: string;
  attempt: number;
  status: "loading" | "ready" | "failed";
}

function SkinArtwork({ skin, championName, panoramic = false, onSourceChange }: {
  skin: ChampionSkin;
  championName: string;
  panoramic?: boolean;
  onSourceChange: (source: string | null) => void;
}) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const viewerImageUrl = !panoramic && skin.viewerImageUrl !== skin.imageUrl ? skin.viewerImageUrl : undefined;
  const [layers, setLayers] = useState<ArtworkLayer[]>([
    { id: 0, imageUrl: skin.imageUrl, attempt: 0, status: "loading" },
  ]);
  const current = layers.at(-1)!;

  // Keep the painted stack during rapid navigation. Unmount superseded requests
  // immediately, even when returning to the same URL before a fade has ended.
  function requestImage(attempt: number) {
    setLayers([
      ...layers.filter((layer) => layer.status === "ready"),
      { id: current.id + 1, imageUrl: skin.imageUrl, attempt, status: "loading" },
    ]);
  }

  if (current.imageUrl !== skin.imageUrl && current.imageUrl !== viewerImageUrl) requestImage(0);

  function finish(source: string | null) {
    // Keep the decoded original and its download if the optional larger rendition fails.
    if (!source && current.imageUrl === viewerImageUrl) {
      setLayers((stack) => stack.slice(0, -1));
      return;
    }
    const updated: ArtworkLayer = { ...current, status: source ? "ready" : "failed" };
    setLayers((stack) => {
      const painted = source && reduceMotion ? [updated] : [...stack.slice(0, -1), updated];
      if (!source || !viewerImageUrl || current.imageUrl === viewerImageUrl) return painted;
      return [...painted, { id: current.id + 1, imageUrl: viewerImageUrl, attempt: 0, status: "loading" }];
    });
    onSourceChange(source);
  }

  async function reveal(image: HTMLImageElement, source: string) {
    // Match the hit area to the uncut image. The surrounding matte dismisses the viewer.
    if (!panoramic && image.naturalHeight) {
      image.style.setProperty("--artwork-ratio", String(image.naturalWidth / image.naturalHeight));
    }
    // A cached resource can still be waiting for its decoded pixels.
    try {
      if (image.decode) await image.decode();
    } catch {
      if (image.isConnected) finish(null);
      return;
    }
    if (image.isConnected) finish(source);
  }

  return (
    <>
      {layers.map((layer) => {
        if (layer.status === "failed") return null;
        const source = layer.attempt ? `${layer.imageUrl}?retry=${layer.attempt}` : layer.imageUrl;
        const pending = layer === current && layer.status === "loading";
        return (
          <div
            key={layer.id}
            className={layer.status === "ready" ? "skin-layer is-ready" : "skin-layer"}
            aria-hidden={layer !== current || undefined}
            onAnimationEnd={() => setLayers((stack) => stack.filter((item) => item.id >= layer.id))}
          >
            <img className="splash-bleed" src={source} alt="" draggable={false} />
            <img
              className="skin-artwork"
              src={source}
              draggable={false}
              alt={t("champion.skinAlt", { skin: skin.name, champion: championName })}
              onLoad={pending ? (event) => void reveal(event.currentTarget, source) : undefined}
              onError={pending ? () => finish(null) : undefined}
            />
          </div>
        );
      })}
      {current.status === "failed" && (
        <div className="skin-artwork-error">
          <p role="status">{t("champion.skinUnavailable")}</p>
          <button type="button" className="skin-viewer-action" onClick={() => requestImage(current.attempt + 1)}>
            {t("common.retry")}
          </button>
        </div>
      )}
    </>
  );
}

const DRAG_THRESHOLD = 6;

function SkinFilmstrip({ skins, index, select, viewer = false }: {
  skins: ChampionSkin[];
  index: number;
  select: (index: number) => void;
  viewer?: boolean;
}) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const stripRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const press = useRef<{ pointerId: number; x: number; offset: number } | null>(null);
  const dragged = useRef(false);
  const [scrollable, setScrollable] = useState(false);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    dragged.current = false;
    const strip = event.currentTarget;
    if (event.pointerType !== "mouse" || event.button !== 0 || strip.scrollWidth <= strip.clientWidth) return;
    press.current = { pointerId: event.pointerId, x: event.clientX, offset: strip.scrollLeft };
    // Capture on the pressed button so a short click still reaches it.
    const target = event.target instanceof Element ? event.target.closest("button") : null;
    (target ?? strip).setPointerCapture(event.pointerId);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const start = press.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!dragged.current && Math.abs(dx) < DRAG_THRESHOLD) return;
    dragged.current = true;
    event.currentTarget.dataset.dragging = "true";
    event.currentTarget.scrollLeft = start.offset - dx;
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (press.current?.pointerId !== event.pointerId) return;
    press.current = null;
    delete event.currentTarget.dataset.dragging;
    if (dragged.current && event.currentTarget.contains(document.activeElement)) {
      activeRef.current?.focus({ preventScroll: true });
    }
  }

  useEffect(() => {
    const strip = stripRef.current;
    const active = activeRef.current;
    if (!strip || !active) return;
    if (strip.contains(document.activeElement)) active.focus({ preventScroll: true });

    const reveal = (behavior: ScrollBehavior) => {
      const rail = strip.getBoundingClientRect();
      const thumbnail = active.getBoundingClientRect();
      if (thumbnail.left >= rail.left && thumbnail.right <= rail.right) return;
      strip.scrollBy({
        left: (thumbnail.left + thumbnail.right - rail.left - rail.right) / 2,
        behavior,
      });
    };

    let width = strip.clientWidth;
    setScrollable(strip.scrollWidth > width);
    const observer = new ResizeObserver(() => {
      setScrollable(strip.scrollWidth > strip.clientWidth);
      if (width === strip.clientWidth) return;
      width = strip.clientWidth;
      reveal("instant");
    });
    observer.observe(strip);

    const frame = requestAnimationFrame(() => reveal(reduceMotion ? "instant" : "smooth"));
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [index, reduceMotion]);

  return (
    <div
      className="skin-strip"
      ref={stripRef}
      role="group"
      aria-label={t(viewer ? "champion.viewerSelect" : "champion.select")}
      data-scrollable={scrollable || undefined}
      onPointerDown={startDrag}
      onPointerMove={drag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onClickCapture={(event) => {
        if (dragged.current && event.detail > 0) event.stopPropagation();
        dragged.current = false;
      }}
    >
      {skins.map((skin, position) => (
        <button
          className="skin-thumbnail"
          key={skin.num}
          ref={position === index ? activeRef : undefined}
          type="button"
          tabIndex={position === index ? 0 : -1}
          aria-current={position === index ? "true" : undefined}
          aria-label={skin.name}
          title={skin.name}
          onClick={() => select(position)}
        >
          <img src={skin.imageUrl} alt="" loading="lazy" draggable={false} onError={(event) => { event.currentTarget.hidden = true; }} />
          <span aria-hidden="true">{skin.name}</span>
        </button>
      ))}
    </div>
  );
}

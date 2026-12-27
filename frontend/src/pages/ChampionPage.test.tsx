import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ChampionDetail } from "@wikilol/contracts";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import { ChampionPage } from "./ChampionPage";

const champion: ChampionDetail = {
  id: "Garen", name: "Garen", title: "The Might of Demacia", roles: ["Fighter", "Tank"],
  lore: "A knight of Demacia.", imageUrl: "/portrait.png",
  skins: [
    { num: 0, name: "Original skin", imageUrl: "/original.jpg" },
    { num: 2, name: "Desert Trooper Garen", imageUrl: "/desert.jpg", description: "Test desert story." },
    { num: 5, name: "Rugged Garen", imageUrl: "/rugged.jpg", description: "Test rugged story." },
  ],
};

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

async function visit(data: ChampionDetail, language = "en") {
  const request = vi.fn(async () => Response.json(data));
  vi.stubGlobal("fetch", request);
  localStorage.setItem("wikilol-language", language);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <MemoryRouter initialEntries={[`/champions/${data.id}`]}>
          <Routes>
            <Route path="/champions/:championId" element={<ChampionPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: data.name, level: 1 });
  return request;
}

it("keeps a single thumbnail tab stop and shares selection and focus with the viewer", async () => {
  const request = await visit(champion);
  expect(screen.getByText(champion.lore)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Back to archive" }).getAttribute("href")).toBe("/champions");
  const strip = within(screen.getByRole("group", { name: "Select skin" }));
  const items = strip.getAllByRole("button");
  items[0]!.focus();
  fireEvent.keyDown(items[0]!, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(items[2]);
  expect(items.map((item) => item.tabIndex)).toEqual([-1, -1, 0]);
  fireEvent.keyDown(items[2]!, { key: "Home" });
  expect(document.activeElement).toBe(items[0]);
  fireEvent.keyDown(items[0]!, { key: "End" });
  const expand = screen.getByRole("button", { name: "Expand Rugged Garen image" });
  fireEvent.click(expand);
  const dialog = screen.getByRole("dialog", { name: "Rugged Garen" });
  fireEvent.keyDown(dialog, { key: "ArrowRight" });
  expect(within(dialog).getByRole("heading").textContent).toBe("Original skin");
  fireEvent.click(within(dialog).getByRole("button", { name: "Next skin" }));
  const link = within(dialog).getByRole("link", { name: "Download" });
  expect(link.hasAttribute("href")).toBe(false);
  fireEvent.load(within(dialog).getByRole("img"));
  expect(link.getAttribute("download")).toBe("Garen-2.jpg");
  expect(link.getAttribute("href")).toBe("/desert.jpg");
  link.focus();
  fireEvent.keyDown(link, { key: "ArrowRight" });
  expect(document.activeElement).toBe(link);
  expect(link.hasAttribute("href")).toBe(false);
  expect(within(dialog).getByRole("heading").textContent).toBe("Desert Trooper Garen");
  fireEvent.load(within(dialog).getByRole("img"));
  expect(within(dialog).getByRole("heading").textContent).toBe("Rugged Garen");
  expect(link.getAttribute("href")).toBe("/rugged.jpg");
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(expand);
  expect(items[2]!.getAttribute("aria-current")).toBe("true");
  expect(request).toHaveBeenCalledExactlyOnceWith("/api/champions/Garen?locale=en_US");
});

it.each(["Garen", "Jade_Garen"])("opens the selected art and keeps the viewer strip optional for %s", async (id) => {
  await visit({ ...champion, id });
  fireEvent.click(screen.getByRole("button", { name: "Rugged Garen" }));
  const expand = screen.getByRole("button", { name: "Expand Rugged Garen image" });
  fireEvent.click(expand);
  const viewer = within(screen.getByRole("dialog", { name: "Rugged Garen" }));
  const art = viewer.getByRole("img", { name: "Rugged Garen for Garen" });
  expect(art.getAttribute("src")).toBe("/rugged.jpg");
  expect(document.activeElement).toBe(viewer.getByRole("button", { name: "Close" }));
  const toggle = viewer.getByRole("button", { name: "Select skin in viewer", expanded: false });
  expect(viewer.queryByRole("group")).toBeNull();
  fireEvent.click(art);
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  const strip = within(viewer.getByRole("group", { name: "Select skin in viewer" }));
  expect(strip.getByRole("button", { name: "Rugged Garen" }).getAttribute("aria-current")).toBe("true");
  fireEvent.click(strip.getByRole("button", { name: "Desert Trooper Garen" }));
  fireEvent.click(toggle);
  expect(viewer.queryByRole("group")).toBeNull();
  const selected = viewer.getByRole("img", { name: "Desert Trooper Garen for Garen" });
  fireEvent.load(selected);
  expect(viewer.getByRole("link", { name: "Download" }).getAttribute("href")).toBe("/desert.jpg");
  fireEvent.click(selected.closest(".skin-viewer-stage")!);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(expand);
  expect(expand.getAttribute("aria-label")).toBe("Expand Desert Trooper Garen image");
  expect(document.body.style.overflow).toBe("");
  fireEvent.click(expand);
  expect(screen.getByRole("dialog", { name: "Desert Trooper Garen" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows one biography for Original and Lord Darius and keeps a distinct skin story separate", async () => {
  const biography = "A biography of Darius.";
  await visit({
    ...champion, id: "Darius", name: "Darius", lore: biography,
    skins: [
      { num: 0, name: "Original skin", imageUrl: "/original.jpg" },
      { num: 1, name: "Lord Darius", imageUrl: "/lord.jpg" },
      { num: 15, name: "God-King Darius", imageUrl: "/king.jpg", description: "Test alternate story." },
    ],
  });
  const next = screen.getByRole("button", { name: "Next skin" });
  for (const name of ["Original skin", "Lord Darius", "God-King Darius", "Original skin"]) {
    fireEvent.load(screen.getByRole("img", { name: `${name} for Darius` }));
    expect(screen.queryByRole("button", { name: /Champion story/ })).toBeNull();
    expect(document.querySelector(".lore-book")).toBeNull();
    expect(document.querySelector(".champion-lore > div > p")).toBeNull();
    if (name === "God-King Darius") {
      expect(screen.getAllByText("Test alternate story.")).toHaveLength(1);
    } else {
      expect(screen.getAllByText(biography)).toHaveLength(1);
      expect(screen.getByText(biography).closest(".skin-copy")).toBeTruthy();
      expect(within(screen.getByRole("region", { name: /Skin gallery/i })).getByText("Champion story")).toBeTruthy();
    }
    fireEvent.click(next);
  }
});

it("keeps the Classic book without repeating matching lore in notes, even with different markup", async () => {
  await visit({
    ...champion, id: "Jade_Garen", classicNotes: [champion.lore, "Separate note."],
    skins: [{ ...champion.skins[0]!, description: "A knight<br> of   Demacia." }],
  });
  expect(screen.getAllByText(champion.lore)).toHaveLength(1);
  expect(screen.queryByText("Separate note.")).toBeNull();
  expect(screen.getByRole("button", { name: /Champion story/ })).toBeTruthy();
});

it("ends the Classic panorama at the filmstrip regardless of the active skin", async () => {
  await visit({ ...champion, id: "Jade_Garen", classicNotes: ["Separate ability note."] });
  const gallery = screen.getByRole("region", { name: "SKIN GALLERY" });
  const strip = within(gallery).getByRole("group", { name: "Select skin" });
  const items = within(strip).getAllByRole("button");
  expect(items).toHaveLength(3);
  for (const [index, item] of items.entries()) {
    fireEvent.click(item);
    fireEvent.load(within(gallery).getByRole("img", { name: /for Garen/ }));
    expect(within(gallery).getByText(champion.skins[index]!.description ?? champion.lore)).toBeTruthy();
    expect(gallery.nextElementSibling).toBeNull();
    expect(screen.queryByRole("img", { name: "Portrait of Garen" })).toBeNull();
    expect(screen.queryByRole("heading", { name: /Classic ability changes/i })).toBeNull();
    expect(screen.queryByText("Separate ability note.")).toBeNull();
    expect(screen.getByRole("button", { name: /Open book/ })).toBeTruthy();
  }
});

it("keeps the Classic book accessible from the original and a skin with its own story", async () => {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(320);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
  await visit({ ...champion, id: "Jade_Garen", classicNotes: ["Separate ability note."] });
  const trigger = screen.getByRole("button", { name: /Champion story/ });
  expect(trigger.closest(".skins-section")).toBeNull();
  expect(trigger.querySelector(".lore-book-edition")?.textContent).toBe("LoL Classic");
  fireEvent.click(screen.getByRole("button", { name: "Next skin" }));
  fireEvent.load(screen.getByRole("img", { name: "Desert Trooper Garen for Garen" }));
  expect(screen.getAllByText("Test desert story.")).toHaveLength(1);
  expect(screen.getByRole("button", { name: /Champion story/ })).toBe(trigger);
  fireEvent.click(trigger);
  const book = screen.getByRole("dialog", { name: /Garen/ });
  fireEvent.click(within(book).getByRole("button", { name: /Open book/ }));
  const spread = within(book).getByRole("region");
  expect(spread.textContent).toContain(champion.lore);
  expect(spread.textContent).not.toContain("Test desert story.");
  expect(screen.getAllByText("Test desert story.")).toHaveLength(1);
});

it.each(["Darius", "Garen"])("isolates the Classic book from Current when revisiting %s", async (name) => {
  const current = { ...champion, id: name, name, lore: "Current biography." };
  const classic = { ...current, id: `Jade_${name}`, lore: "Archived biography.", classicNotes: [] };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === `/api/champions/${current.id}?locale=en_US`) return Response.json(current);
    if (url === `/api/champions/${classic.id}?locale=en_US`) return Response.json(classic);
    throw new Error("Unexpected request");
  }));
  localStorage.setItem("wikilol-language", "en");
  let navigate!: ReturnType<typeof useNavigate>;
  function DetailRoute() {
    navigate = useNavigate();
    return <ChampionPage />;
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <MemoryRouter initialEntries={[`/champions/${current.id}?era=classic`, `/champions/${classic.id}`]} initialIndex={0}>
          <Routes>
            <Route path="/champions/:championId" element={<DetailRoute />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
  async function checkCurrent() {
    expect(await screen.findByText(current.lore)).toBeTruthy();
    expect(screen.getByText("Current League")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Open book/ })).toBeNull();
    expect(document.querySelector(".lore-book")).toBeNull();
    expect(screen.queryByText(classic.lore)).toBeNull();
  }
  await checkCurrent();
  for (let visit = 0; visit < 2; visit++) {
    await act(async () => { await navigate(1); });
    expect(await screen.findByText(classic.lore)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Open book/ }));
    expect(screen.getByRole("dialog", { name: new RegExp(name) })).toBeTruthy();
    await act(async () => { await navigate(-1); });
    await checkCurrent();
  }
});

it("does not turn a skin description or notes into a missing biography", async () => {
  await visit({ ...champion, id: "Jade_Garen", lore: " <br/> ", classicNotes: ["Notes."], skins: [champion.skins[1]!] });
  expect(screen.getByText("Test desert story.")).toBeTruthy();
  expect(screen.queryByText("Notes.")).toBeNull();
  expect(screen.queryByRole("button", { name: /Champion story/ })).toBeNull();
});

it("keeps the book when there is no gallery and filters biography copies out of Classic notes", async () => {
  await visit({ ...champion, id: "Jade_Garen", skins: [], classicNotes: [champion.lore, "Different note."] });
  expect(screen.getAllByText(champion.lore)).toHaveLength(1);
  expect(screen.getByText("Different note.")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Champion story/ })).toBeTruthy();
});

it("renders fallback biography markup as text with line breaks", async () => {
  await visit({ ...champion, lore: "<p>First &amp; second.<br/>Third.</p>" });
  const text = screen.getByText("First & second. Third.");
  expect(text.textContent).toBe("First & second.\nThird.");
  expect(text.closest(".skin-description")).toBeTruthy();
  expect(document.querySelector(".champion-story")).toBeNull();
});

it("keeps the painted art and description together and ignores superseded decodes", async () => {
  await visit(champion);
  const next = screen.getByRole("button", { name: "Next skin" });
  const art = () => screen.getByRole("img", { name: /for Garen/ });
  fireEvent.load(art());
  fireEvent.click(next);
  const desert = art();
  fireEvent.load(desert);
  fireEvent.animationEnd(desert.parentElement!);
  const story = screen.getByText("Test desert story.");
  fireEvent.keyDown(story, { key: "End" });
  expect(art()).toBe(desert);

  fireEvent.click(next);
  const rugged = art();
  let release!: () => void;
  const decoding = new Promise<void>((resolve) => { release = resolve; });
  Object.defineProperty(rugged, "decode", { value: () => decoding });
  fireEvent.load(rugged);
  expect(desert.isConnected).toBe(true);
  expect(story.isConnected).toBe(true);
  expect(screen.queryByText("Test rugged story.")).toBeNull();
  fireEvent.click(next);
  const original = art();
  expect(rugged.isConnected).toBe(false);
  fireEvent.load(original);
  await act(async () => { release(); await decoding; });
  expect(screen.getByRole("heading", { name: "Original skin" })).toBeTruthy();
  expect(screen.queryByText(/Test .* story/)).toBeNull();
  expect(desert.isConnected).toBe(true);
  fireEvent.animationEnd(original.parentElement!);
  expect(desert.isConnected).toBe(false);
});

it("loads larger artwork only in the viewer and discards a late upgrade after navigation", async () => {
  const larger = "/api/assets/skin/Aatrox/0.jpg?variant=viewer";
  await visit({ ...champion, skins: [{ ...champion.skins[0]!, viewerImageUrl: larger }, champion.skins[1]!] });
  fireEvent.load(screen.getByRole("img", { name: /Original skin/ }));
  expect(document.querySelector(`img[src="${larger}"]`)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Expand Original skin image" }));
  const viewer = within(screen.getByRole("dialog"));
  const link = viewer.getByRole("link", { name: "Download" });
  const original = viewer.getByRole("img");
  fireEvent.load(original);
  const upgrade = viewer.getByRole("img");
  expect(upgrade.getAttribute("src")).toBe(larger);
  expect(original.isConnected).toBe(true);
  expect(link.getAttribute("href")).toBe("/original.jpg");
  let release!: () => void;
  const decoding = new Promise<void>((resolve) => { release = resolve; });
  Object.defineProperty(upgrade, "decode", { value: () => decoding });
  fireEvent.load(upgrade);
  fireEvent.click(viewer.getByRole("button", { name: "Next skin" }));
  expect(upgrade.isConnected).toBe(false);
  fireEvent.load(viewer.getByRole("img"));
  await act(async () => { release(); await decoding; });
  expect(link.getAttribute("href")).toBe("/desert.jpg");
  fireEvent.click(viewer.getByRole("button", { name: "Previous skin" }));
  fireEvent.load(viewer.getByRole("img"));
  fireEvent.load(viewer.getByRole("img"));
  expect(link.getAttribute("href")).toBe(larger);
  expect(viewer.getByRole("heading").textContent).toBe("Original skin");
});

it("keeps the original and its download if the viewer upgrade fails", async () => {
  await visit({ ...champion, skins: [{ ...champion.skins[0]!, viewerImageUrl: "/api/assets/skin/large.jpg" }] });
  fireEvent.click(screen.getByRole("button", { name: "Expand Original skin image" }));
  const viewer = within(screen.getByRole("dialog"));
  const original = viewer.getByRole("img");
  fireEvent.load(original);
  fireEvent.error(viewer.getByRole("img"));
  expect(viewer.getByRole("img")).toBe(original);
  expect(viewer.getByRole("link", { name: "Download" }).getAttribute("href")).toBe("/original.jpg");
  expect(viewer.queryByRole("button", { name: "Try again" })).toBeNull();
});

it("recovers from undecodable art without offering a broken download", async () => {
  await visit(champion);
  fireEvent.click(screen.getByRole("button", { name: "Expand Original skin image" }));
  const viewer = within(screen.getByRole("dialog"));
  const art = viewer.getByRole("img");
  Object.defineProperty(art, "decode", { value: async () => { throw new Error("Broken JPEG"); } });
  fireEvent.load(art);
  const retry = await viewer.findByRole("button", { name: "Try again" });
  const link = viewer.getByRole("link", { name: "Download" });
  expect(link.hasAttribute("href")).toBe(false);
  fireEvent.click(retry);
  fireEvent.load(viewer.getByRole("img"));
  expect(link.getAttribute("href")).toBe("/original.jpg?retry=1");
});

it("distinguishes mouse dragging from clicks and leaves touch scrolling and keys alone", async () => {
  await visit(champion);
  const strip = screen.getByRole("group", { name: "Select skin" });
  const [first, second, third] = within(strip).getAllByRole("button");
  Object.defineProperties(strip, { clientWidth: { value: 120 }, scrollWidth: { value: 300 } });
  const capture = vi.fn();
  Object.defineProperty(second!, "setPointerCapture", { value: capture });
  const mouse = { button: 0, pointerType: "mouse", pointerId: 1, clientX: 90 };
  fireEvent.pointerDown(second!, mouse);
  fireEvent.pointerMove(second!, { ...mouse, clientX: 40 });
  expect(strip.scrollLeft).toBe(50);
  expect(strip.dataset.dragging).toBe("true");
  fireEvent.pointerUp(second!, mouse);
  fireEvent.click(second!, { detail: 1 });
  expect(first!.getAttribute("aria-current")).toBe("true");
  expect(strip.dataset.dragging).toBeUndefined();
  fireEvent.pointerDown(second!, mouse);
  fireEvent.pointerMove(second!, { ...mouse, clientX: 87 });
  fireEvent.pointerUp(second!, mouse);
  fireEvent.click(second!, { detail: 1 });
  expect(second!.getAttribute("aria-current")).toBe("true");
  fireEvent.pointerDown(second!, { ...mouse, pointerType: "touch" });
  fireEvent.pointerMove(second!, { ...mouse, pointerType: "touch", clientX: 12 });
  expect(capture).toHaveBeenCalledTimes(2);
  expect(strip.scrollLeft).toBe(50);
  fireEvent.keyDown(second!, { key: "ArrowRight" });
  expect(third!.getAttribute("aria-current")).toBe("true");
});

it("distinguishes horizontal swipes from scrolling, pinch gestures and taps", async () => {
  await visit(champion);
  const expand = screen.getByRole("button", { name: "Expand Original skin image" });
  const finger = { clientX: 150, clientY: 100 };
  for (const [touches, end] of [
    [[finger], { clientX: 90, clientY: 200 }],
    [[finger], { clientX: 140, clientY: 100 }],
    [[finger, finger], { clientX: 50, clientY: 100 }],
  ]) {
    fireEvent.touchStart(expand, { touches });
    fireEvent.touchEnd(expand, { changedTouches: [end] });
    expect(screen.getByRole("heading", { name: "Original skin" })).toBeTruthy();
  }
  fireEvent.touchStart(expand, { touches: [finger] });
  fireEvent.touchEnd(expand, { changedTouches: [{ clientX: 45, clientY: 105 }] });
  fireEvent.click(expand, { detail: 1 });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("heading", { name: "Desert Trooper Garen" })).toBeTruthy();
  fireEvent.click(expand);
  const viewer = screen.getByRole("dialog");
  const art = within(viewer).getByRole("img");
  fireEvent.touchStart(art, { touches: [finger] });
  fireEvent.touchEnd(art, { changedTouches: [{ clientX: 245, clientY: 100 }] });
  expect(within(viewer).getByRole("heading").textContent).toBe("Original skin");
});

it("preserves the Spanish Classic book, archive route and original asset after a retry", async () => {
  const historical = "/images/classic/5.24.1/Garen_5.jpg";
  const request = await visit({
    ...champion, id: "Jade_Garen", classicNotes: ["Cambio de prueba."],
    skins: [{ name: "Garen tipo duro", num: 5, imageUrl: historical, description: "Texto del aspecto clásico." }],
  }, "es");
  expect(request).toHaveBeenCalledExactlyOnceWith("/api/champions/Jade_Garen?locale=es_ES");
  expect(screen.getByRole("link", { name: "Volver al archivo" }).getAttribute("href")).toBe("/champions?era=classic");
  expect(screen.queryByText("Cambio de prueba.")).toBeNull();
  expect(screen.queryByText("Cambios de habilidades en Classic")).toBeNull();
  fireEvent.load(screen.getByRole("img", { name: /Garen tipo duro/ }));
  expect(screen.getAllByText("Texto del aspecto clásico.")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Aspecto siguiente" })).toBeNull();
  expect(screen.queryByRole("group")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Historia del campeón/ }));
  const book = screen.getByRole("dialog", { name: /Historia del campeón/ });
  fireEvent.click(within(book).getByRole("button", { name: "Cerrar libro" }));
  fireEvent.click(screen.getByRole("button", { name: "Ampliar imagen de Garen tipo duro" }));
  const viewer = within(screen.getByRole("dialog", { name: "Garen tipo duro" }));
  expect(viewer.queryByRole("button", { name: "Seleccionar aspecto en el visor" })).toBeNull();
  expect(viewer.queryByRole("button", { name: "Aspecto siguiente" })).toBeNull();
  fireEvent.error(viewer.getByRole("img"));
  expect(viewer.getByRole("link", { name: "Descargar" }).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(viewer.getByRole("button", { name: "Reintentar" }));
  fireEvent.load(viewer.getByRole("img"));
  expect(viewer.getByRole("link", { name: "Descargar" }).getAttribute("href")).toBe(historical + "?retry=1");
});

it("still renders the dossier without inventing missing art or a Classic story", async () => {
  await visit({ ...champion, id: "Jade_Garen", skins: [], lore: "", classicNotes: ["Notes only."] });
  expect(screen.getByText("Notes only.")).toBeTruthy();
  expect(screen.getByRole("img", { name: "Portrait of Garen" }).getAttribute("src")).toBe(champion.imageUrl);
  expect(screen.queryByRole("region", { name: "SKIN GALLERY" })).toBeNull();
  expect(screen.queryByRole("button", { name: /Champion story/ })).toBeNull();
});

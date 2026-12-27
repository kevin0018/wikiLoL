import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ChampionDetail } from "@wikilol/contracts";
import { MemoryRouter, Route, Routes } from "react-router-dom";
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
    const story = screen.queryByRole("button", { name: /Champion story/ });
    if (name === "God-King Darius") {
      expect(screen.getAllByText("Test alternate story.")).toHaveLength(1);
      expect(story).toBeTruthy();
      expect(document.querySelector(".champion-lore > div > p")).toBeNull();
    } else {
      expect(screen.getAllByText(biography)).toHaveLength(1);
      expect(screen.getByText(biography).closest(".skin-copy")).toBeTruthy();
      expect(screen.getByText("Champion story")).toBeTruthy();
      expect(story).toBeNull();
    }
    fireEvent.click(next);
  }
});

it("does not repeat matching Classic lore in a book or notes, even with different markup", async () => {
  await visit({
    ...champion, id: "Jade_Garen", classicNotes: [champion.lore, "Separate note."],
    skins: [{ ...champion.skins[0]!, description: "A knight<br> of   Demacia." }],
  });
  expect(screen.getAllByText(champion.lore)).toHaveLength(1);
  expect(screen.getByText("Separate note.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Champion story/ })).toBeNull();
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

it("preserves the Spanish Classic book, notes, archive route and original asset after a retry", async () => {
  const historical = "/images/classic/5.24.1/Garen_5.jpg";
  const request = await visit({
    ...champion, id: "Jade_Garen", classicNotes: ["Cambio de prueba."],
    skins: [{ name: "Garen tipo duro", num: 5, imageUrl: historical, description: "Texto del aspecto clásico." }],
  }, "es");
  expect(request).toHaveBeenCalledExactlyOnceWith("/api/champions/Jade_Garen?locale=es_ES");
  expect(screen.getByRole("link", { name: "Volver al archivo" }).getAttribute("href")).toBe("/champions?era=classic");
  expect(screen.getByText("Cambio de prueba.")).toBeTruthy();
  fireEvent.load(screen.getByRole("img", { name: /Garen tipo duro/ }));
  expect(screen.getAllByText("Texto del aspecto clásico.")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Aspecto siguiente" })).toBeNull();
  expect(screen.queryByRole("group")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Historia del campeón/ }));
  const book = screen.getByRole("dialog", { name: /Historia del campeón/ });
  fireEvent.click(within(book).getByRole("button", { name: "Cerrar libro" }));
  fireEvent.click(screen.getByRole("button", { name: "Ampliar imagen de Garen tipo duro" }));
  const viewer = within(screen.getByRole("dialog", { name: "Garen tipo duro" }));
  fireEvent.error(viewer.getByRole("img"));
  expect(viewer.getByRole("link", { name: "Descargar" }).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(viewer.getByRole("button", { name: "Reintentar" }));
  fireEvent.load(viewer.getByRole("img"));
  expect(viewer.getByRole("link", { name: "Descargar" }).getAttribute("href")).toBe(historical + "?retry=1");
});

it("still renders the dossier without inventing missing art or a Classic story", async () => {
  await visit({ ...champion, id: "Jade_Garen", skins: [], lore: "", classicNotes: ["Notes only."] });
  expect(screen.getByText("Notes only.")).toBeTruthy();
  expect(screen.queryByRole("region", { name: "SKIN GALLERY" })).toBeNull();
  expect(screen.queryByRole("button", { name: /Champion story/ })).toBeNull();
});

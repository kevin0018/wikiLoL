import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
    { num: 2, name: "Desert Trooper Garen", imageUrl: "/desert.jpg" },
    { num: 5, name: "Rugged Garen", imageUrl: "/rugged.jpg" },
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
  expect(link.getAttribute("download")).toBe("Garen-2.jpg");
  expect(link.getAttribute("href")).toBe("/desert.jpg");
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(expand);
  expect(items[1]!.getAttribute("aria-current")).toBe("true");
  expect(request).toHaveBeenCalledExactlyOnceWith("/api/champions/Garen?locale=en_US");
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
    skins: [{ name: "Garen tipo duro", num: 5, imageUrl: historical }],
  }, "es");
  expect(request).toHaveBeenCalledExactlyOnceWith("/api/champions/Jade_Garen?locale=es_ES");
  expect(screen.getByRole("link", { name: "Volver al archivo" }).getAttribute("href")).toBe("/champions?era=classic");
  expect(screen.getByText("Cambio de prueba.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Aspecto siguiente" })).toBeNull();
  expect(screen.queryByRole("group")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Historia del campeón/ }));
  const book = screen.getByRole("dialog", { name: /Historia del campeón/ });
  fireEvent.click(within(book).getByRole("button", { name: "Cerrar libro" }));
  fireEvent.click(screen.getByRole("button", { name: "Ampliar imagen de Garen tipo duro" }));
  const viewer = within(screen.getByRole("dialog", { name: "Garen tipo duro" }));
  fireEvent.error(viewer.getByRole("img"));
  expect(viewer.getByRole("button", { name: "Descargar" }).hasAttribute("disabled")).toBe(true);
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

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import { ChampionLoreBook } from "./ChampionLoreBook";

const story = {
  name: "Darius",
  epithet: "the Hand of Noxus",
  era: "Current",
  lore: "Darius leads the Trifarian Legion.",
  illustrationUrl: "/darius.jpg",
};

beforeEach(() => {
  localStorage.setItem("wikilol-language", "en");
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("prefers-reduced-motion"),
    addEventListener() {},
  }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  // jsdom has no layout. Give the measuring page space for the short story.
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(320);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem("wikilol-language");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

function openBook() {
  render(<I18nProvider><ChampionLoreBook {...story} /></I18nProvider>);
  const trigger = screen.getByRole("button", { name: /Champion story/ });
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: /Darius/ });
  const book = within(dialog);
  const cover = book.getByRole("button", { name: /Open book/ });
  expect(document.activeElement).toBe(cover);
  fireEvent.click(cover);
  return { trigger, dialog, book };
}

it("reads the story and final illustration without waiting for animations in reduced motion", () => {
  const { book, dialog } = openBook();
  const spread = book.getByRole("region", { name: "1 of 2" });
  expect(document.activeElement).toBe(spread);
  expect(spread.textContent).toContain(story.lore);
  fireEvent.keyDown(dialog, { key: "ArrowRight" });
  expect(book.getByRole("status").textContent).toBe("2 of 2");
  expect(book.getByRole("img").getAttribute("src")).toBe(story.illustrationUrl);
  fireEvent.keyDown(dialog, { key: "ArrowRight" });
  expect(book.getByRole("status").textContent).toBe("2 of 2");
  fireEvent.keyDown(dialog, { key: "ArrowLeft" });
  expect(book.getByRole("status").textContent).toBe("1 of 2");
  fireEvent.click(book.getByRole("button", { name: "Cover" }));
  expect(document.activeElement).toBe(book.getByRole("button", { name: /Open book/ }));
});

it("returns focus to the trigger and reopens at the cover after closing on the last page", () => {
  const { trigger, book } = openBook();
  fireEvent.click(book.getByRole("button", { name: "Next" }));
  expect(book.getByRole("status").textContent).toBe("2 of 2");
  fireEvent.click(book.getByRole("button", { name: "Close book" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  expect(document.activeElement).toBe(book.getByRole("button", { name: /Open book/ }));
});

it("only turns pages for one-finger horizontal swipes and handles a missing illustration", () => {
  const { book } = openBook();
  const spread = book.getByRole("region");
  const finger = { clientX: 180, clientY: 100 };
  const swipe = (touches: typeof finger[], clientX: number, clientY: number) => {
    fireEvent.touchStart(spread, { touches });
    fireEvent.touchEnd(spread, { changedTouches: [{ clientX, clientY }] });
  };
  swipe([finger], 170, 104);
  swipe([finger], 120, 200);
  swipe([finger, finger], 80, 110);
  expect(book.getByRole("status").textContent).toBe("1 of 2");
  swipe([finger], 80, 110);
  fireEvent.error(book.getByRole("img"));
  expect(book.getByText("This illustration could not be loaded.")).toBeTruthy();
  swipe([finger], 270, 110);
  expect(spread.textContent).toContain(story.lore);
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ChallengerEntry } from "@wikilol/contracts";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import { HomePage } from "./HomePage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const players = [
  { gameName: "Lúa + Eco", tagLine: "001" },
  { gameName: "Ash & Snow", tagLine: "ABC" },
  { gameName: "Río", tagLine: "XYZ" },
  { gameName: "Cloud", tagLine: "004" },
  { gameName: "별빛", tagLine: "005" },
].map(({ gameName, tagLine }, index) => ({
  puuid: `fixture-${index}`, gameName, tagLine, riotIdForDisplay: `${gameName}#${tagLine}`,
  iconUrl: `/icons/${index}.png`, leaguePoints: 1500 - index, wins: 75, losses: 25,
}));

function ProfileRoute() {
  const { search } = useLocation();
  return <output>{search}</output>;
}

function visit(entries: ChallengerEntry[], language = "en") {
  localStorage.setItem("wikilol-language", language);
  vi.stubGlobal("fetch", vi.fn(async (request: string) => {
    const url = new URL(request, "http://localhost");
    if (url.pathname === "/api/league/challenger") return Response.json(entries);
    if (url.pathname === "/api/league/challenger/picks") {
      return Response.json({
        "fixture-0": [{ championId: 1, championName: "Annie", championImageUrl: "/annie.png", gamesPlayed: 3 }],
      });
    }
    throw new Error(`Unexpected request: ${url.pathname}`);
  }));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/account" element={<ProfileRoute />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

it.each(players)("links the ranked player $gameName to their EUW profile exactly once", async (player) => {
  visit(players);
  const ladder = within(screen.getByRole("region", { name: "Top of the server" }));
  const link = await ladder.findByRole("link", { name: `View profile of ${player.riotIdForDisplay}` });
  expect(ladder.getAllByRole("link")).toHaveLength(players.length);
  expect(link.tabIndex).toBe(0);
  expect(link.querySelector("a, button, [tabindex]")).toBeNull();
  const name = within(link).getByText(player.gameName);
  link.focus();
  expect(document.activeElement).toBe(link);
  fireEvent.click(name);
  const search = (await screen.findByRole("status")).textContent!;
  expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
    gameName: player.gameName, tagLine: player.tagLine, region: "EUW",
  });
});

it("keeps champion tooltips keyboard accessible outside the profile link", async () => {
  visit(players, "es");
  const portrait = await screen.findByAltText("Annie");
  fireEvent.load(portrait);
  const pick = portrait.closest<HTMLElement>("[tabindex]")!;
  expect(pick.tabIndex).toBe(0);
  expect(pick.closest("a")).toBeNull();
  pick.focus();
  expect(document.activeElement).toBe(pick);
  fireEvent.click(portrait);
  expect(screen.getByRole("link", { name: "Ver perfil de Lúa + Eco#001" })).toBeTruthy();
});

it("does not offer a profile for an incomplete or invalid Riot ID", async () => {
  visit([{ ...players[0]!, tagLine: null }, { ...players[1]!, gameName: "   " }]);
  const ladder = within(screen.getByRole("region", { name: "Top of the server" }));
  expect(await ladder.findAllByText("Riot ID unavailable")).toHaveLength(2);
  expect(ladder.queryByRole("link")).toBeNull();
});

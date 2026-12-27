import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import { AccountPage } from "./AccountPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

it("keeps the latest form and champion records independent of pagination and sorting", async () => {
  const games = Array.from({ length: 20 }, (_, i) => ({
    matchId: `EUW1_${i}`, championName: i < 8 ? "Vi" : "Ahri", championImageUrl: null,
    position: i < 8 ? "JUNGLE" : "MIDDLE", win: i < 8, kills: 6, deaths: 2, assists: 4,
    durationSeconds: 1800, farm: 180, queueId: 420, startedAt: 0,
  }));
  const fetchMock = vi.fn(async (request: string) => {
    switch (new URL(request, "http://localhost").pathname) {
      case "/api/account/profile":
        return Response.json({
          gameName: "Example", tagLine: "TAG", region: "EUW", puuid: "fixture",
          iconUrl: "/icon.png", summonerLevel: 42,
        });
      case "/api/account/activity":
        return Response.json({ matches: games, mostPlayed: [], nextStart: 20 });
      case "/api/account/activity/matches":
        return Response.json({ matches: [{ ...games[0], matchId: "EUW1_21", championName: "Garen" }] });
      default:
        return Response.json([]);
    }
  });
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <MemoryRouter initialEntries={["/account?gameName=Example&tagLine=TAG&region=EUW"]}>
          <AccountPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );

  const form = within(await screen.findByRole("region", { name: "Recent performance" }));
  expect(form.getByText("40%")).toBeTruthy();
  expect(form.getByRole("img", { name: /^Oldest to newest · Defeat.*Victory$/ })).toBeTruthy();
  const toggle = screen.getByRole("button", { name: "Champions and roles" });
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  const breakdown = within(document.getElementById(toggle.getAttribute("aria-controls")!)!);
  expect(breakdown.getByText("Vi")).toBeTruthy();
  expect(breakdown.queryByText("Ahri")).toBeNull();
  expect(breakdown.getByText("Jungle")).toBeTruthy();
  fireEvent.click(breakdown.getByRole("button", { name: "Most played" }));
  expect(breakdown.getByText("12 games")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(4);

  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("Page 2");
  expect(screen.getByRole("button", { name: /Open scoreboard: Garen/ })).toBeTruthy();
  expect(form.getByText("Last 20 games")).toBeTruthy();
  expect(form.getByText("+80 pp")).toBeTruthy();
  expect(breakdown.getByText("Ahri")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(5);
});

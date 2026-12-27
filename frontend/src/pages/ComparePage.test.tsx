import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useSearchParams } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import { ComparePage } from "./ComparePage";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

function Matchups() {
  const [, setSearchParams] = useSearchParams();

  return (
    <>
      <button onClick={() => setSearchParams("a=ALPHA%23TAG&b=Charlie%23TAG")}>Second matchup</button>
      <button onClick={() => setSearchParams("a=Bravo%23TAG&b=Charlie%23TAG")}>Third matchup</button>
      <ComparePage />
    </>
  );
}

it("reuses each player's profile, ranks, masteries and activity when their opponent or side changes", async () => {
  const requests: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (request: string) => {
    const url = new URL(request, "http://localhost");
    const resource = url.pathname.split("/").pop();
    const gameName = url.searchParams.get("gameName");
    const player = gameName?.toLowerCase() ?? url.searchParams.get("puuid");
    requests.push(`${resource}:${player}`);

    if (resource === "profile") {
      return Response.json({
        gameName,
        tagLine: "TAG",
        region: "EUW",
        puuid: player,
        iconUrl: "/icon.png",
        summonerLevel: 100,
      });
    }
    if (resource === "activity") {
      return Response.json({ matches: [], mostPlayed: [] });
    }
    return Response.json([]);
  }));

  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <MemoryRouter initialEntries={["/compare?a=Alpha%23TAG&b=Bravo%23TAG"]}>
          <Matchups />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );

  await waitFor(() => expect(requests).toHaveLength(8));
  await waitFor(() => expect(screen.getAllByText("No matches are available in the recent history.")).toHaveLength(2));
  expect(screen.queryByText("CS/min")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Second matchup" }));
  await screen.findByRole("heading", { name: "Charlie" });
  await waitFor(() => expect(requests).toHaveLength(12));
  fireEvent.click(screen.getByRole("button", { name: "Third matchup" }));
  await screen.findByRole("heading", { name: "Bravo" });

  expect(requests.sort()).toEqual(
    ["activity", "mastery", "profile", "rank"].flatMap((resource) =>
      ["alpha", "bravo", "charlie"].map((player) => `${resource}:${player}`),
    ),
  );
});

it("keeps the available history visible when the other player is throttled", async () => {
  window.localStorage.setItem("wikilol-language", "es");
  vi.stubGlobal("fetch", async (request: string) => {
    const url = new URL(request, "http://localhost");
    if (url.pathname.endsWith("/profile")) {
      const gameName = url.searchParams.get("gameName");
      return Response.json({
        gameName, tagLine: "TAG", region: url.searchParams.get("region"),
        puuid: gameName, iconUrl: "/icon.png", summonerLevel: 42,
      });
    }
    if (!url.pathname.endsWith("/activity")) return Response.json([]);
    if (url.searchParams.get("puuid") === "Bravo") {
      return Response.json({}, { status: 429, headers: { "Retry-After": "30" } });
    }
    return Response.json({
      matches: [{
        matchId: "EUW1_1", championName: "Ahri", championImageUrl: null, position: "MIDDLE",
        win: true, kills: 4, deaths: 0, assists: 2, farm: 173, durationSeconds: 1200, queueId: 420, startedAt: 0,
      }],
      mostPlayed: [],
    });
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <MemoryRouter initialEntries={["/compare?a=Alpha%23TAG&b=Bravo%23TAG&br=KR"]}>
          <ComparePage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );

  const first = within(await screen.findByRole("article", { name: "Alpha#TAG · EUW" }));
  const second = within(await screen.findByRole("article", { name: "Bravo#TAG · KR" }));
  await first.findByRole("region", { name: "Rendimiento reciente" });
  await second.findByText(/Límite de solicitudes/);
  expect(second.queryByRole("button", { name: "Reintentar" })).toBeNull();
  expect(second.queryByText("CS/min")).toBeNull();
  expect(first.getByText("Última partida")).toBeTruthy();
  expect(first.getByText("8,7")).toBeTruthy();
  expect(first.getByText("Central")).toBeTruthy();
  expect(first.getByText("Sin muertes")).toBeTruthy();
  expect(first.getByText("Tendencia a partir de 6 partidas")).toBeTruthy();
  expect(screen.getByAltText("Garen").getAttribute("src")).toBe("/api/assets/skin/Garen/13.jpg");
  expect(screen.getByAltText("Darius").getAttribute("src")).toBe("/api/assets/skin/Darius/15.jpg");
});

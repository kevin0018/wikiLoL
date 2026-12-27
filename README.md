# wikiLoL

[Versión en español](./README.es.md)

[![CI](https://github.com/kevin0018/wikiLoL/actions/workflows/ci.yml/badge.svg)](https://github.com/kevin0018/wikiLoL/actions/workflows/ci.yml)

Explore League of Legends champions across two eras, review a player's last
20 games or compare two Riot IDs across regions. The interface supports
English and Spanish and remembers your language choice.

[Open wikiLoL](https://wiki-lol-k.vercel.app/) ·
[Champion archive](https://wiki-lol-k.vercel.app/champions) ·
[Compare players](https://wiki-lol-k.vercel.app/compare) ·
[Riot Developer Portal](https://developer.riotgames.com/apis)

[![Ekko’s panoramic gallery with his biography and a strip of selectable skins](./docs/wikiLoL-gallery-en.jpg)](https://wiki-lol-k.vercel.app/champions/Ekko)

## Current and LoL Classic

Open [Ekko](https://wiki-lol-k.vercel.app/champions/Ekko) and drag the thumbnail
strip, swipe through the artwork or use the arrow keys. The caption follows the
selected skin. When a skin has no story of its own, the gallery shows the
champion’s biography.

| [Aatrox · Current](https://wiki-lol-k.vercel.app/champions/Aatrox) | [Ahri · LoL Classic](https://wiki-lol-k.vercel.app/champions/Jade_Ahri) |
| --- | --- |
| [![Aatrox’s original skin in the expanded viewer](./docs/wikiLoL-viewer-en.jpg)](./docs/wikiLoL-viewer-en.jpg) | [![Ahri’s illustrated book open to the first two pages](./docs/wikiLoL-classic-en.jpg)](./docs/wikiLoL-classic-en.jpg) |
| **Expand image** shows the full illustration. Aatrox’s original skin loads Riot’s 1920 × 1080 artwork on demand. | **Open book** lets you turn the pages of Ahri’s archived story. The book is exclusive to Classic champions with archived lore. |

## Player profiles and comparisons

Enter a Riot ID and region on the [home page](https://wiki-lol-k.vercel.app/)
or open a player’s card on the EUW Challenger leaderboard. The profile brings
together rank, champion mastery, results by role and recent matches. Open a
match to see both teams’ items, damage, gold and farm.

[![Demo profile with the last 20 results, win rate, KDA, CS per minute and match history](./docs/wikiLoL-profile-en.jpg)](./docs/wikiLoL-profile-en.jpg)

[Compare two players](https://wiki-lol-k.vercel.app/compare) side by side and
share the result by URL. The profile and comparison screenshots use fictional
players and match data in the published interface.

<details>
<summary>View the EUW and KR comparison and how the statistics are calculated</summary>

![Alpha and Bravo compared across regions with win rates and champion masteries](./docs/wikiLoL-compare-en.jpg)

- The summary uses up to 20 recent matches across all queues. Paging through
  older results leaves that sample unchanged.
- KDA uses combined totals. CS per minute divides recorded farm by the minutes
  played in those games. Kill participation averages the reported percentages.
- The trend compares the newest half of the sample with the preceding equal
  number of matches. It shows the win rate change in percentage points when
  each group has at least three games.
- The best champions rank by wins, then fewer losses. Matches without an
  assigned role appear separately.

</details>

## Architecture

```mermaid
flowchart LR
  browser["React SPA"] --> api["Express API / BFF"]
  api --> handlers["Queries + Handlers"]
  handlers --> account["AccountRepository"]
  handlers --> champions["ChampionRepository"]
  account --> riot["Riot APIs"]
  champions --> dragon["Data Dragon"]
  api --> assets["Cacheable asset proxy"]
  contracts["@wikilol/contracts · Zod"] --> browser
  contracts --> api
```

The frontend uses the backend for Riot API data and remote images. The backend
keeps the Riot API key server-side and validates upstream data. The frontend
serves the archived Classic splash art extracted at build time.

### Decisions worth reviewing

- Shared Zod contracts between the frontend and backend without leaking Riot's
  internal models to the client.
- CQRS-style use cases, with dependencies wired from a single composition root.
- Value objects for regions and queue types before data reaches infrastructure.
- Validation for every upstream response and consistent HTTP error translation.
- Caching for the Data Dragon version, resolved Riot IDs, and assets exposed
  through stable URLs.
- Purpose-built loading, error, empty, and reduced-motion states.

## Stack

- **Workspace:** pnpm
- **Frontend:** React 19, TypeScript, Vite, TanStack Query, Motion, and Tailwind CSS
- **Backend:** Node.js, Express 5, TypeScript, and Zod
- **Contracts:** shared `@wikilol/contracts` package
- **Application:** one `Query` and `Handler` per CQRS use case
- **Testing:** Vitest and Supertest

## Project structure

```text
wikiLoL/
├── frontend/                  # React + TypeScript SPA
├── backend/                   # Express API and Riot proxy
├── packages/
│   └── contracts/             # Shared DTOs, Zod schemas, and types
├── tokens.css                 # Interface design tokens
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

The shared contracts describe the public API exclusively. Internal Riot and
Data Dragon responses remain encapsulated in the backend. Routes validate
input and dispatch queries; handlers depend on `AccountRepository` or
`ChampionRepository`, with adapters provided by a single composition root.
`Region` and `QueueType` are domain value objects created by the HTTP layer
after validating its DTOs with Zod.

## Local development

Requirements:

- Node.js 22 or newer
- pnpm 10
- `tar` to unpack the Classic artwork
- A Riot API key for player and leaderboard routes

Install all dependencies from the repository root:

```bash
pnpm install
```

Create `backend/.env`:

```dotenv
RIOT_API_KEY=RGAPI-...
PORT=3000
```

For a frontend on a different origin, set `CORS_ALLOWED_ORIGINS` in the
backend to a comma-separated list of allowed frontend origins. Local Vite
origins on port 5173 are allowed during development. Set the backend URL in
`frontend/.env`:

```dotenv
VITE_BACKEND_URL=http://localhost:3000
```

Build the shared contracts and start the frontend and backend:

```bash
pnpm --filter @wikilol/contracts build
pnpm dev
```

The first frontend startup or build downloads the pinned Data Dragon archive
(376 MB) and extracts the Classic splash images. The archive is cached under
`node_modules/.cache/wikilol`, and the generated images are ignored by Git.

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:3000`

## Commands

```bash
pnpm typecheck
pnpm test
pnpm build
```

The production build runs in dependency order: contracts, backend, then
frontend.

## Vercel deployment

The application deploys as a single Vercel project: the SPA is served from `/`,
while Express handles every `/api/*` route through a Function.

1. Import the repository and keep the project root set to `./`.
2. Add `RIOT_API_KEY` to the Production, Preview, and Development environments.
3. Leave `VITE_BACKEND_URL` unset so the frontend uses the same-origin API.
4. Deploy. `vercel.json` already configures pnpm, the build, Vite's output,
   React Router's fallback, and the Express Function.

Before removing previous deployments, verify these routes on the new URL:

- `/`
- `/champions/Akali`
- `/api/champions`
- `/api/league/challenger?region=EUW&count=5`

## API

| Route | Description |
| --- | --- |
| `GET /api/meta` | Current Data Dragon patch |
| `GET /api/champions` | Current and LoL Classic champion rosters |
| `GET /api/champions/:id` | Champion lore and skins |
| `GET /api/account/profile` | Player profile by Riot ID |
| `GET /api/account/rank` | Player ranked standings |
| `GET /api/account/mastery` | Highest champion masteries |
| `GET /api/account/activity` | First page of recent matches and most-played champions |
| `GET /api/account/activity/matches` | Older match history, 20 matches per page |
| `GET /api/account/matches/:matchId` | Scoreboard, items, damage, gold, and farm for both teams |
| `GET /api/account/most-played` | Most-played champions from recent matches |
| `GET /api/league/challenger` | Challenger leaderboard |
| `GET /api/league/challenger/picks` | Recent champion picks for up to five leaderboard players |
| `GET /api/assets/*` | Cacheable image proxy |

The backend caches the current Data Dragon patch and reuses match payloads
across history and scoreboards. The Classic gallery prefers verified historical
art from Riot's Classic catalog and uses the official 5.24.1 archive when
Classic serves the same art as the current catalog.

Account and league routes share a limit of 30 requests per IP per minute per
backend instance. When Riot responds with `429`, the instance pauses requests
to that Riot host for the time specified by `Retry-After`.

The Vercel CDN can reuse complete player and standings responses for 60 seconds
and serve them for another 60 seconds during revalidation. Each warm instance
coalesces identical Riot calls and keeps up to 512 validated responses. A single
rolling budget allows 18 calls per second and 95 per two minutes across all
hosts. Short bursts wait up to 2.5 seconds per call. Longer waits return
`429` with `Retry-After` and the UI skips automatic retries. Riot application
counters can pause a host at 95% usage. Separate instances can race before
those counters arrive, so this is not a distributed quota guarantee.

## Legal notice

League of Legends, its characters, images, and related data are property of
Riot Games, Inc. wikiLoL is not affiliated with, endorsed by, or sponsored by
Riot Games. This repository is a non-commercial personal and educational
project.

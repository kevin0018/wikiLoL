# wikiLoL

[English version](./README.md)

[![CI](https://github.com/kevin0018/wikiLoL/actions/workflows/ci.yml/badge.svg)](https://github.com/kevin0018/wikiLoL/actions/workflows/ci.yml)

Explora los campeones de League of Legends en dos épocas, repasa las últimas
20 partidas de un jugador o compara dos Riot ID de regiones distintas. La
interfaz está disponible en español e inglés y recuerda el idioma que elijas.

[Abrir wikiLoL](https://wiki-lol-k.vercel.app/) ·
[Archivo de campeones](https://wiki-lol-k.vercel.app/champions) ·
[Comparar jugadores](https://wiki-lol-k.vercel.app/compare) ·
[Portal de desarrolladores de Riot](https://developer.riotgames.com/apis)

[![Galería panorámica de Ekko con su biografía y una tira de aspectos seleccionables](./docs/wikiLoL-gallery-es.jpg)](https://wiki-lol-k.vercel.app/champions/Ekko)

## League actual y LoL Classic

Abre la ficha de [Ekko](https://wiki-lol-k.vercel.app/champions/Ekko) y
arrastra las miniaturas, desliza la ilustración o usa las flechas del teclado.
El texto cambia con el aspecto seleccionado. Si el aspecto carece de historia
propia, la galería muestra la biografía del campeón.

| [Aatrox · League actual](https://wiki-lol-k.vercel.app/champions/Aatrox) | [Ahri · LoL Classic](https://wiki-lol-k.vercel.app/champions/Jade_Ahri) |
| --- | --- |
| [![Aspecto original de Aatrox en el visor ampliado](./docs/wikiLoL-viewer-es.jpg)](./docs/wikiLoL-viewer-es.jpg) | [![Libro ilustrado de Ahri abierto por las dos primeras páginas](./docs/wikiLoL-classic-es.jpg)](./docs/wikiLoL-classic-es.jpg) |
| **Ampliar imagen** muestra la ilustración completa. Al ampliar el aspecto original de Aatrox, el visor carga la imagen de Riot de 1920 × 1080. | **Abrir libro** permite pasar las páginas de la historia de Ahri. El libro es exclusivo de los campeones de Classic con historia archivada. |

## Perfiles y comparación

Introduce un Riot ID y una región en la [portada](https://wiki-lol-k.vercel.app/)
o abre la tarjeta de un jugador de la clasificación Challenger de EUW. El perfil
reúne el rango, las maestrías, los resultados por rol y el historial reciente.
Abre una partida para consultar los objetos, el daño, el oro y el farm de ambos
equipos.

[![Perfil de ejemplo con los últimos 20 resultados, porcentaje de victorias, KDA, CS por minuto e historial](./docs/wikiLoL-profile-es.jpg)](./docs/wikiLoL-profile-es.jpg)

[Compara dos jugadores](https://wiki-lol-k.vercel.app/compare) y comparte el
resultado mediante un enlace. Las capturas del perfil y la comparativa muestran
la interfaz publicada con jugadores y partidas ficticios.

<details>
<summary>Ver la comparativa entre EUW y KR y cómo se calculan las estadísticas</summary>

![Comparativa de Alpha y Bravo con sus porcentajes de victorias y maestrías](./docs/wikiLoL-compare-es.jpg)

- El resumen usa hasta 20 partidas recientes de todas las colas. La muestra se
  mantiene al consultar páginas anteriores del historial.
- El KDA se calcula con los totales acumulados. Los CS por minuto se obtienen
  dividiendo el farm registrado entre los minutos de esas partidas. La
  participación en bajas es la media de los porcentajes disponibles.
- La tendencia compara la mitad más reciente de la muestra con el mismo número
  de partidas anteriores. Muestra el cambio en el porcentaje de victorias en
  puntos porcentuales cuando cada grupo tiene al menos tres partidas.
- Los mejores campeones se ordenan por victorias y, en caso de empate, por
  menos derrotas. Las partidas sin rol asignado se muestran aparte.

</details>

## Arquitectura

```mermaid
flowchart LR
  browser["React SPA"] --> api["Express API / BFF"]
  api --> handlers["Queries + Handlers"]
  handlers --> account["AccountRepository"]
  handlers --> champions["ChampionRepository"]
  account --> riot["Riot APIs"]
  champions --> dragon["Data Dragon"]
  api --> assets["Proxy cacheable de assets"]
  contracts["@wikilol/contracts · Zod"] --> browser
  contracts --> api
```

El frontend usa el backend para obtener datos de Riot e imágenes remotas. El
backend mantiene la clave de Riot en el servidor y valida las respuestas
externas. El frontend sirve las ilustraciones históricas de Classic que se
extraen durante la compilación.

### Decisiones que merece la pena revisar

- Contratos Zod compartidos entre frontend y backend sin filtrar los modelos
  internos de Riot al cliente.
- Casos de uso organizados con CQRS y dependencias conectadas desde un único
  composition root.
- Value objects para región y tipo de cola antes de alcanzar infraestructura.
- Validación de todas las respuestas externas y traducción consistente de
  errores HTTP.
- Caché para la versión de Data Dragon, Riot IDs resueltos y assets expuestos
  mediante URLs estables.
- Estados específicos de carga, error, vacío y movimiento reducido.

## Stack

- **Workspace:** pnpm
- **Frontend:** React 19, TypeScript, Vite, TanStack Query, Motion y Tailwind CSS
- **Backend:** Node.js, Express 5, TypeScript y Zod
- **Contratos:** paquete compartido `@wikilol/contracts`
- **Aplicación:** un `Query` y un `Handler` por caso de uso CQRS
- **Tests:** Vitest y Supertest

## Estructura del proyecto

```text
wikiLoL/
├── frontend/                  # SPA React + TypeScript
├── backend/                   # API Express + proxy de Riot
├── packages/
│   └── contracts/             # DTOs, esquemas Zod y tipos compartidos
├── tokens.css                 # Tokens de diseño de la interfaz
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

Los contratos compartidos representan exclusivamente la API pública. Las
respuestas internas de Riot y Data Dragon permanecen encapsuladas en el
backend. Las rutas validan la entrada y despachan queries; los handlers
dependen de `AccountRepository` o `ChampionRepository` y reciben los
adaptadores desde un único composition root. `Region` y `QueueType` son value
objects del dominio creados por la capa HTTP después de validar sus DTO con
Zod.

## Desarrollo local

Requisitos:

- Node.js 22 o superior
- pnpm 10
- `tar` para extraer las ilustraciones de Classic
- Una API key de Riot para las rutas de jugadores y clasificación

Instala todas las dependencias desde la raíz:

```bash
pnpm install
```

Crea `backend/.env`:

```dotenv
RIOT_API_KEY=RGAPI-...
PORT=3000
```

Si el frontend se sirve desde otro origen, configura `CORS_ALLOWED_ORIGINS`
en el backend con los orígenes del frontend separados por comas. Durante el
desarrollo se permiten los orígenes locales de Vite en el puerto 5173.
Configura la URL del backend en `frontend/.env`:

```dotenv
VITE_BACKEND_URL=http://localhost:3000
```

Compila los contratos compartidos e inicia el frontend y el backend:

```bash
pnpm --filter @wikilol/contracts build
pnpm dev
```

El primer arranque o compilación del frontend descarga el paquete fijado de
Data Dragon (376 MB) y extrae las ilustraciones de Classic. El paquete se guarda
en `node_modules/.cache/wikilol` y Git ignora las imágenes generadas.

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:3000`

## Comandos

```bash
pnpm typecheck
pnpm test
pnpm build
```

El build de producción se ejecuta en orden de dependencias: contratos, backend
y frontend.

## Despliegue en Vercel

La aplicación se despliega como un único proyecto de Vercel: la SPA se sirve
desde `/` y Express atiende todas las rutas `/api/*` mediante una Function.

1. Importa el repositorio y deja la raíz del proyecto en `./`.
2. Añade `RIOT_API_KEY` en los entornos Production, Preview y Development.
3. No definas `VITE_BACKEND_URL`; el frontend utiliza la API del mismo origen.
4. Despliega. `vercel.json` ya configura pnpm, el build, la salida de Vite, el
   fallback de React Router y la Function de Express.

Antes de retirar despliegues anteriores, comprueba estas rutas en la nueva URL:

- `/`
- `/champions/Akali`
- `/api/champions`
- `/api/league/challenger?region=EUW&count=5`

## API

| Ruta | Descripción |
| --- | --- |
| `GET /api/meta` | Parche actual de Data Dragon |
| `GET /api/champions` | Catálogos actual y LoL Classic |
| `GET /api/champions/:id` | Lore y aspectos de un campeón |
| `GET /api/account/profile` | Perfil por Riot ID |
| `GET /api/account/rank` | Clasificación del jugador |
| `GET /api/account/mastery` | Mejores maestrías de campeón |
| `GET /api/account/activity` | Primera página del historial y campeones más jugados |
| `GET /api/account/activity/matches` | Partidas anteriores, 20 por página |
| `GET /api/account/matches/:matchId` | Marcador, objetos, daño, oro y farm de los dos equipos |
| `GET /api/account/most-played` | Campeones más jugados en partidas recientes |
| `GET /api/league/challenger` | Clasificación Challenger |
| `GET /api/league/challenger/picks` | Campeones jugados recientemente por hasta cinco jugadores de la clasificación |
| `GET /api/assets/*` | Proxy cacheable de imágenes |

El backend guarda en caché el parche actual de Data Dragon y reutiliza los
datos de partidas entre el historial y el marcador. La galería Classic usa
las ilustraciones históricas verificadas del catálogo Classic de Riot y
recurre al archivo oficial 5.24.1 cuando Classic sirve el arte actual.

Las rutas de cuenta y liga comparten un límite de 30 peticiones por IP y minuto
en cada instancia del backend. Si Riot devuelve `429`, la instancia pausa
las llamadas a ese host durante el tiempo indicado en `Retry-After`.

La CDN de Vercel puede reutilizar respuestas completas de perfiles y clasificación
durante 60 segundos y servirlas otros 60 mientras las revalida. Cada instancia
agrupa peticiones idénticas a Riot y guarda hasta 512 respuestas validadas.
Todas las rutas comparten un máximo de 18 llamadas por segundo y 95 cada dos
minutos en ventanas móviles. Las ráfagas esperan hasta 2,5 segundos por llamada.
Para esperas mayores, la API devuelve `429` con `Retry-After` y la interfaz evita
reintentos automáticos. Los contadores de Riot permiten pausar un host al llegar
al 95 % de uso. Varias instancias pueden enviar solicitudes antes de recibir esos
contadores, por lo que el límite global entre instancias no está garantizado.

## Aviso legal

League of Legends, sus personajes, imágenes y datos relacionados son propiedad
de Riot Games, Inc. wikiLoL no está afiliado, respaldado ni patrocinado por
Riot Games. Este repositorio es un proyecto personal y educativo sin fines
comerciales.

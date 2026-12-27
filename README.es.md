# wikiLoL

[English version](./README.md)

[![CI](https://github.com/kevin0018/wikiLoL/actions/workflows/ci.yml/badge.svg)](https://github.com/kevin0018/wikiLoL/actions/workflows/ci.yml)

Aplicación full stack para consultar y comparar perfiles, rangos, maestrías y
campeones de League of Legends.

[Demo en vivo](https://wiki-lol-k.vercel.app/) ·
[Riot Developer Portal](https://developer.riotgames.com/apis)

[![Clasificación e historial de partidas de Kaori](./docs/wikiLoL-profile-es.jpg)](https://wiki-lol-k.vercel.app/account?gameName=Kaori&tagLine=EUW33&region=EUW)

## Características destacadas

- Buscar un Riot ID y consultar su nivel, clasificación y maestrías.
- Consultar el historial de 20 en 20, con objetos, farm, participación en bajas
  y multibajas. Al abrir una partida se muestra el marcador de los dos equipos
  con el daño, el oro y el farm de cada jugador.
- Comparar hasta 20 partidas recientes de todas las colas. El KDA usa los
  totales, los CS/min se calculan sobre los minutos con farm conocido y la
  participación en bajas promedia los porcentajes disponibles. La tendencia
  mide en puntos porcentuales el cambio en la tasa de victoria entre dos
  bloques de igual tamaño, con al menos tres partidas por bloque. Los campeones
  se ordenan por victorias y luego por menos derrotas. Las partidas sin rol
  asignado se muestran aparte.
- Comparar dos jugadores —incluso de regiones distintas— mediante una URL
  compartible.
- Recorrer los catálogos actual y LoL Classic, filtrarlos por rol y explorar
  sus galerías de aspectos. En Classic se puede leer la historia de los
  campeones en un libro ilustrado y ver sus splash arts históricos.
- Utilizar la interfaz en inglés o español, con detección del idioma del
  navegador y preferencia manual persistente.
- Consultar la clasificación Challenger de EUW desde la portada.

[![Libro ilustrado de la historia de Ahri en LoL Classic](./docs/wikiLoL-classic-es.jpg)](https://wiki-lol-k.vercel.app/champions/Jade_Ahri)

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

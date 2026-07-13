# ♠️ Spades Scorekeeper

A real-time multiplayer scorekeeping web app for Spades. Create a game, share the
4-character room code, and everyone sees bids, tricks, bags and standings update live.

## Features

- Any number of teams (2+), each with a name and a pick-your-own avatar
- Per-round bid entry with the house rule: **total bids can never equal the round number**
- Total tricks per round must equal the round number
- Scoring: made bid = `bid × 10 + 1 per overtrick`; overtricks become **bags**; every 5 bags = **-50**; missed bid = `-bid × 10`
- Rounds scale with decks and teams (2 players per team): `floor(52 × decks / (2 × teams))` — e.g. 2 decks + 4 teams = 13 rounds
- Live leader banner after every round, full round history, winner screen
- Persistent games (survive server restarts) — rejoin any time with the room code

## Tech stack

- **Client**: React + Vite (in `client/`)
- **Server**: Node.js + Express + Socket.IO (in `server/`)
- **Persistence**: Prisma ORM — SQLite locally, Postgres (Supabase) in production

## Local development

```bash
# 1. Install everything
npm run install:all

# 2. Set up the database (SQLite)
cd server
echo 'DATABASE_URL="file:./dev.db"' > .env
npx prisma db push
cd ..

# 3. Run the backend (port 3001)
npm run dev:server

# 4. In another terminal, run the frontend (port 5173, proxies to 3001)
npm run dev:client
```

Open http://localhost:5173.

## Tests

```bash
npm test
```

Runs the rules-engine unit tests (bid validation, trick validation, scoring, bags,
penalties, standings).

## Deploying free on Render + Supabase

1. Push this repo to your personal GitHub.
2. Create a free Postgres database at [supabase.com](https://supabase.com) and copy the
   connection string (Settings → Database → Connection string, URI format).
3. In `server/prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`.
4. Sign in at [render.com](https://render.com) with GitHub and click **New → Blueprint**,
   pointing at this repo (it reads `render.yaml`).
5. Set the `DATABASE_URL` environment variable to your Supabase connection string.
6. Deploy. Render builds the client, pushes the Prisma schema, and serves everything
   from one free web service. Share the URL with your friends.

> Note: Render free services sleep after inactivity; the first request may take ~30s.
> Game data is safe in Supabase regardless.

## API

| Method | Path | Body | Description |
|--------|------|------|-------------|
| POST | `/api/games` | `{ teams: [{name, avatar}], numberOfDecks }` | Create game, returns room code |
| GET | `/api/games/:roomId` | — | Full game state + standings |
| POST | `/api/games/:roomId/rounds` | `{ entries: [{teamId, bid, tricks}] }` | Score a round (validates rules) |

Socket.IO: emit `join` with the room code; receive `gameState` on every update.

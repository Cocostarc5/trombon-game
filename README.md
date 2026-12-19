# TROMBON — Online Multiplayer Bluffing Card Game

**TROMBON** is a real-time, browser-based online multiplayer card game built with **TypeScript, React, Vite, Node.js, Express, and Socket.IO**.

Players compete around a virtual felt table in private invite-code rooms or public random matchmaking, placing 1–3 cards face down, bluffing their rank, calling **TROMBON!** to expose liars, and automatically burning four-of-a-kind sets.

---

## Features

- **Real Online Multiplayer (No Bots / No Fakes):** Authoritative Node.js + Socket.IO backend manages all rooms, turns, deck shuffling, card secrecy, bluff detection, and burning.
- **Private Rooms & Invite Codes:** Create custom rooms (4–8 players, turn timer, rank rule, challenge mode, extra wild Jokers) and share a unique 6-character invite code.
- **Public Random Matchmaking:** Automatically queues players and launches a 4-player match the instant enough players join.
- **Anti-Cheat & Secret Hands:** The server never sends opponents' cards or face-down pile cards to any client. Out-of-turn plays and invalid card IDs are rejected server-side.
- **Disconnect & Reconnect Recovery:** Persistent session tokens allow disconnected players to rejoin their seat and hand automatically within the grace window.
- **Polished Dark-Table UI:** Smooth animations, Web Audio API synthesized sound effects (including a dramatic brass Trombon blast!), live turn timers, event log, and responsive mobile + desktop layout.

---

## Game Rules & Documented Assumptions

1. **Deck & Wild Jokers**
   - Uses a standard **52-card deck** for **4 to 8 players**.
   - Cards are dealt equally. When 52 does not divide evenly (e.g., 5 players = 52 % 5 = 2), **wild Jokers** are added automatically to balance hands (`5 players -> 3 Jokers = 55 cards, 11 each`).
   - Jokers are wild and match any declared rank. **Jokers can never be burned.**
   - *Configurable assumption:* Hosts can optionally enable *"Add wild Jokers even when deck divides evenly"* in Create Room settings.

2. **Playing Cards & Bluffing**
   - On your turn, select **1, 2, or 3 cards**, place them face down on the central pile, and announce a rank (e.g., *"Two Kings"*).
   - You may lie about what you actually played.
   - *Configurable assumption:* **Rank Rule** defaults to `Match Pile Rank` (the player starting a pile picks a rank, e.g., *"Two 2s"*, and every next player must also play that rank or lie/bluff until someone calls **TROMBON!**). Hosts can switch to `Free Any Rank` in Create Room settings.

3. **Calling TROMBON!**
   - After a play, the next active player may click **CALL TROMBON!** to reveal the face-down cards just played.
   - **Bluff caught (lie):** The player who played the cards collects the entire central pile.
   - **Truth (including wild Jokers):** The challenger collects the entire central pile.
   - *Configurable assumption:* **Challenge Mode** defaults to `Next Player` (as described in the rules). Hosts can switch to `Any Player` for faster party play.

4. **Auto-Burn Four of a Kind**
   - Whenever a player holds **4 cards of the same normal rank** (e.g., 4 Kings), those 4 cards are automatically burned and permanently removed from the game.
   - Jokers never burn.

5. **Game Ending**
   - Players who empty their hands are safely eliminated from active play.
   - The game continues until **only two players remain with cards**.
   - The first player to empty their hand is crowned the winner, and the victory screen clearly lists eliminated players and the remaining two players.

---

## Project Structure

```text
trombon/
├── shared/                   # Shared TypeScript types & pure card game rules
│   └── src/
│       ├── types.ts
│       ├── rules.ts
│       └── index.ts
├── server/                   # Authoritative Node.js + Express + Socket.IO server
│   └── src/
│       ├── config.ts
│       ├── index.ts
│       ├── game/
│       │   ├── GameEngine.ts
│       │   ├── RoomManager.ts
│       │   └── Matchmaker.ts
│       ├── socket/
│       │   └── handlers.ts
│       └── __tests__/
│           ├── rules.test.ts
│           └── multiplayer.test.ts
├── client/                   # React + Vite frontend
│   └── src/
│       ├── App.tsx
│       ├── index.css
│       ├── hooks/useGameClient.ts
│       ├── lib/{socket,sound,storage}.ts
│       └── components/       # MainMenu, RoomLobby, GameTable, PlayingCard, etc.
├── Dockerfile                # Production multi-stage container (serves API + WS + UI)
├── render.yaml               # One-click Render Blueprint config
├── .env.example
└── package.json              # npm workspaces root
```

---

## Local Development

### Prerequisites
- Node.js **20+** (tested on Node v26)
- npm **10+**

### 1. Install Dependencies
```bash
npm install
```

### 2. Build Shared Package & Run Dev Servers
```bash
npm run build --workspace=shared
```
Then open two terminals:
```bash
# Terminal 1 — Backend (http://localhost:3001)
npm run dev:server

# Terminal 2 — Frontend (http://localhost:5173)
npm run dev:client
```
Open `http://localhost:5173` in 4 browser tabs (or incognito windows) to play locally with 4 real WebSocket connections.

### 3. Production Build & Start (Single Server)
```bash
npm run build
npm start
```
The Node server serves both the built frontend (`client/dist`) and the Socket.IO WebSocket backend on `http://localhost:3001`.

### 4. Run Automated Tests
```bash
npm test
```
Runs both unit tests (`rules.test.ts`) and real Socket.IO integration tests (`multiplayer.test.ts`) with 4–5 live simulated clients covering room creation, invite codes, equal dealing, secret hands, bluffing, Joker wilds, reconnects, matchmaking, and game completion.

---

## 24/7 Cloud Hosting & Deployment Guide

> **Important Status Note:** This project is **deployment-ready and tested locally**, including a production `Dockerfile`, `render.yaml`, and health-check endpoint (`/api/health`). It will be accessible 24/7 through a public URL once you deploy it to a cloud host using one of the options below.

### Recommended Setup: Single-Service Docker Hosting (Render / Railway / Fly.io)

Because TROMBON's Express server automatically serves both the built React frontend **and** WebSockets on the same origin, single-service hosting gives you:
- Zero CORS configuration issues
- Full 24/7 WebSocket support
- HTTPS (`wss://`) out of the box
- Simple one-URL sharing with friends

#### Option A: Render (Easiest)
1. Push this `trombon` folder to a GitHub repository.
2. Sign in to [render.com](https://render.com) → **New +** → **Blueprint**.
3. Select your repository (Render automatically detects `render.yaml` and `Dockerfile`).
4. Click **Apply** and wait for the build to complete.
5. Share your public `https://<your-app>.onrender.com` URL with friends!

> *Tip:* Render's free tier may spin down after 15 minutes of inactivity. For true zero-sleep 24/7 availability, choose Render's **Starter** plan (or Railway/Fly.io always-on container).

#### Option B: Railway
1. Push this repository to GitHub.
2. Sign in to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**.
3. Railway automatically builds the `Dockerfile`.
4. Add environment variables from `.env.example` (`NODE_ENV=production`).
5. Under **Settings → Networking**, click **Generate Domain** to get your public URL.

#### Option C: Fly.io
```bash
fly launch
fly deploy
```

### Alternative Split Hosting (Vercel Frontend + Render/Railway Backend)
1. Deploy `server/` on Render or Railway and copy its public URL (e.g., `https://trombon-api.onrender.com`).
2. Set `CORS_ORIGIN=https://your-frontend.vercel.app` on the backend.
3. Deploy `client/` on Vercel with environment variable `VITE_SERVER_URL=https://trombon-api.onrender.com` and build command `npm run build --workspace=client`.

### Database / Persistent Storage
- **No external database is required** to play Trombon. Active game rooms, hands, timers, and matchmaking queues live in server memory for ultra-low latency and automatic cleanup when rooms empty.
- If you later scale to **multiple backend instances** or want **player accounts/leaderboards**, add:
  - **Redis** (`@socket.io/redis-adapter`) for multi-node Socket.IO state & matchmaking synchronization.
  - **PostgreSQL** (Supabase / Neon) for user accounts, win/loss stats, and match history.

---

## Health Check Endpoint

`GET /api/health` returns JSON with live server metrics:
```json
{
  "status": "ok",
  "service": "trombon-server",
  "rooms": 1,
  "playersOnline": 4,
  "queueSize": 0,
  "uptimeSeconds": 124
}
```

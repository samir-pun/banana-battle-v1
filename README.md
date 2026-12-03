# Banana Battle

A multiplayer puzzle game. Players log in, pick a nickname and an avatar,
create or join a room, and race to solve the same banana puzzle. Faster
answers score more points, and every wrong guess costs a life.

Built with Node.js, Express, Socket.IO and SQLite as a set of
**microservices** behind one gateway, using the external
[Banana Game API](https://marcconrad.com/uob/banana/) by Marc Conrad.

## Architecture

```
                         Browser
                            |
                  http://localhost:5001
                            |
                     +-------------+
                     |   gateway   |   serves public/, security headers,
                     |    :5001    |   forwards requests and WebSockets
                     +-------------+
                       |         |
          /api/auth    |         |   /api/status, /socket.io
                       v         v
              +-------------+  +--------------+   X-Internal-Key   +----------------+
              | auth-service|<-|  game-service|------------------->| puzzle-service |
              |    :5002    |  |     :5004    |  GET /internal/    |     :5003      |
              +-------------+  +--------------+   round-puzzle     +----------------+
                    |           (rooms in memory)                           |
              users + sessions                                              v
               (SQLite file)                                      Banana Game API
                                                                 (external, REST/JSON)
```

| Service | Port | Responsibility | Owns |
|---|---|---|---|
| **gateway** | 5001 | Single entry point. Serves the front-end, adds security headers, forwards `/api/auth` to auth-service and `/api/status` + `/socket.io` to game-service | nothing |
| **auth-service** | 5002 | Register, log in, log out, "who am I" (`/api/auth/me`) | users and login sessions (its own SQLite database) |
| **puzzle-service** | 5003 | Fetches puzzles from the Banana API and validates them. Internal only: the gateway does not forward to it | nothing (stateless) |
| **game-service** | 5004 | Rooms, rounds, timer, lives, points, chat, Socket.IO events | rooms and game state (in memory) |

The services talk to each other over plain HTTP:

- **gateway to services:** reverse proxy (HTTP and WebSocket upgrade).
- **game-service to auth-service:** `GET /api/auth/me` with the browser's
  cookie, to find out who a socket belongs to.
- **game-service to puzzle-service:** `GET /internal/round-puzzle`, protected
  by a shared secret in the `X-Internal-Key` header.

## Requirements

- Node.js 20.6 or newer (the start scripts use `--env-file`)

## Run it

```bash
npm run install:all
```

Create the `.env` file of each service from its example:

```bash
for d in gateway services/auth-service services/puzzle-service services/game-service; do
  cp $d/.env.example $d/.env
done
```

Then set the two secrets. Make a long random value for each:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

- `services/auth-service/.env`: set `SESSION_SECRET` to one value.
- `services/puzzle-service/.env` **and** `services/game-service/.env`: set
  `INTERNAL_API_KEY` to the **same** value in both files.

Start everything with one command and open http://localhost:5001

```bash
npm start
```

For auto-restart while developing: `npm run dev`. Run all automated tests
with `npm test`.

The services read their `.env` only at start-up, so restart after changing one.

## How to play

1. Create an account (or log in).
2. Choose a nickname and customise your avatar, then click **Play now** to
   create a room, or enter a friend's room code and click **Join a room**.
3. The host clicks **Start game**. Everyone gets the same puzzle.
4. Type the number you think is the answer. You have **2 lives per round**:
   a wrong guess costs one, and with none left you cannot guess until the
   next round.
5. The faster you solve it, the more points you earn. Solving after losing
   a life gives half points.
6. A round ends when the timer runs out or everyone is done. After a
   5-second pause the next round starts. The player with the most points
   after the last round wins. During each pause you see the points every
   player earned in that round, and at the end a podium shows the final
   ranking.
7. Use the chat to talk to the room. Once you have solved a puzzle, your
   messages only reach other players who have solved it, so nobody can give
   the answer away.

## Design notes

### Interoperability

- `services/puzzle-service/src/services/banana.service.js` is the only file
  that talks to the Banana API (a REST call over HTTPS that returns JSON).
  The response shape is validated, and the puzzle image URL is only accepted
  if it is `https` and on an allowed host.
- The services interoperate over HTTP with JSON: the gateway proxies requests,
  game-service asks auth-service who a cookie belongs to, and asks
  puzzle-service for a puzzle. Each service could be rewritten in another
  language without the others noticing, as long as it keeps the same endpoints.
- Puzzle answers are returned only to game-service over the internal endpoint.
  Browsers never see an answer until a round has ended.

### Event-driven programming

- The browser and game-service talk through Socket.IO events. The server
  pushes updates (players, rounds, results, chat) instead of the browser
  asking for them. See the event table below.
- Game flow is driven by events and timers: a round starts on `startGame`,
  ends on a timeout or when everyone has answered, then a pause timer starts
  the next one.
- Socket.IO middleware (`io.use`) authenticates every connection before any
  event handler runs.

### Virtual identity

- Passwords are hashed with bcrypt and stored in auth-service's SQLite
  database. Password rules reject short, common, repetitive and
  username-containing passwords.
- A signed, `httpOnly`, `sameSite=lax` session cookie keeps you logged in
  (`secure` in production). The session is stored in SQLite, so it survives a
  restart, and a new session ID is issued at login (prevents session fixation).
- Login uses one generic error message and a dummy hash comparison, so neither
  the message nor the response time reveals whether a username exists.
- Other services never read sessions. They ask auth-service
  (`/api/auth/me`), so auth-service is the only place that decides who is
  logged in.
- The identity of every player comes from the session, never from anything
  the browser sends. Open sockets are re-checked against auth-service every
  30 seconds, so logging out (or an expired session) disconnects them.

### Version control

- The original monolith is kept in the Git history, and the conversion to
  microservices was done on a separate `microservices` branch and merged
  through a pull request.
- Tags mark the two architectures: `v1-monolith` and `v2-microservices`.
- The repository is split by service (`gateway/`, `services/...`), and each
  service has its own `package.json`, tests and `.env.example`, so each part
  can change and be reviewed on its own.
- Dependabot (`.github/dependabot.yml`) checks the npm dependencies of every
  service each week.

## Security measures

| Risk | Measure |
|---|---|
| Clickjacking, MIME sniffing, script injection | Gateway sends a Content-Security-Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and a referrer policy (helmet) |
| Information leak | `X-Powered-By` is disabled in every service |
| Password guessing and mass sign-ups | Login and register are rate limited per address (auth-service) |
| Same account twice | One account can be in only one room at a time |
| Room spam and server overload | Room actions (create, join, start) are rate limited per account, and the total number of rooms is capped |
| Chat flooding | At most 5 messages per 10 seconds per socket, max 120 characters |
| Socket outliving a login | Sockets are re-checked every 30 seconds and cut off after one session lifetime |
| Direct access to puzzle answers | puzzle-service has no public routes; its only endpoint needs the shared `X-Internal-Key` (compared in constant time) |
| Untrusted data from the external API | Response shape and image URL (https + allowed host) are validated |
| Vulnerable dependencies | `npm audit` and Dependabot |

## Settings

Each service has a `.env` file (see its `.env.example`).

| Service | Variable | Meaning |
|---|---|---|
| gateway | `PORT` | Port (default 5001) |
| gateway | `AUTH_URL`, `GAME_URL` | Where to forward requests |
| gateway | `BANANA_IMAGE_HOSTS` | Allowed puzzle image hosts for the CSP (optional) |
| auth-service | `PORT` | Port (default 5002) |
| auth-service | `SESSION_SECRET` | Secret that signs the login cookie (**required**) |
| auth-service | `TRUST_PROXY` | Number of proxies in front of it (`1`: the gateway) |
| auth-service | `AUTH_MAX_ATTEMPTS`, `AUTH_WINDOW_MS`, `DATABASE_PATH` | Optional overrides, mainly for tests |
| puzzle-service | `PORT` | Port (default 5003) |
| puzzle-service | `INTERNAL_API_KEY` | Shared secret with game-service (**required**) |
| puzzle-service | `BANANA_IMAGE_HOSTS` | Allowed puzzle image hosts (optional) |
| game-service | `PORT` | Port (default 5004) |
| game-service | `AUTH_URL`, `PUZZLE_URL` | Where to reach the other services |
| game-service | `INTERNAL_API_KEY` | Same value as in puzzle-service (**required**) |
| game-service | `ROUNDS_PER_GAME`, `ROUND_DURATION_MS`, `ROUND_GAP_MS` | Optional game timing overrides |
| game-service | `MAX_ROOMS`, `ROOM_ACTIONS_PER_WINDOW`, `START_GAME_PER_WINDOW`, `SOCKET_REVALIDATE_MS` | Optional abuse-limit overrides |

The game rules and limits live in `services/game-service/src/config.js`.

## Project structure

```
gateway/
  src/server.js          static files, security headers, proxy
services/
  auth-service/
    src/                 app.js, server.js, config.js
      middleware/        session, session store, rate limiting
      routes/            auth.routes.js
      services/          user.service.js (accounts)
      utils/             password rules
    tests/
    data/                SQLite database (created automatically, not in Git)
  puzzle-service/
    src/                 server.js, config.js
      middleware/        internal key check
      services/          Banana API client, round puzzle
    tests/
  game-service/
    src/                 server.js, config.js
      sockets/           Socket.IO events
      services/          rooms, game engine, auth and puzzle clients
      utils/             input validation, rate limiter
    tests/
public/
  index.html             landing page (nickname, avatar, rooms)
  login.html             log in / create account
  game.html              layout of the game screen
  css/                   style.css, game.css
  js/                    avatar.js, auth.js, game.js, results.js, podium.js, main.js
  image/avatar/          avatar sprite atlases
```

## Socket events

| Direction | Events |
|---|---|
| Browser to server | `createRoom`, `joinRoom`, `startGame`, `submitAnswer`, `chatMessage`, `leaveRoom` |
| Server to browser | `roomCreated`, `roomJoined`, `playersUpdate`, `roundStarted`, `guessResult`, `playerSolved`, `roundEnded`, `gameOver`, `chatMessage`, `systemMessage`, `gameError` |

## Tests

`npm test` runs the automated tests of the three services with Node's
built-in test runner (no extra libraries):

- **auth-service:** account creation and login, password rules, the SQLite
  session store, secure cookie settings.
- **game-service:** the game engine (rounds, lives, points), room state,
  input validation, the rate limiter.
- **puzzle-service:** the internal key check and the image URL validation.

## Limitations

- Rooms and games live in game-service's memory, so they are lost when it
  restarts and it can only run as a single instance. Scaling it out would
  need a shared store such as Redis.
- Each service uses its own database or memory by design, but auth-service
  uses SQLite, which suits one server only.
- Traffic between the services is plain HTTP on localhost. A real deployment
  would put them on a private network or add TLS, and would terminate HTTPS
  at the gateway (set `NODE_ENV=production` so the `secure` cookie flag is on).
- The internal API key is a single shared secret. Stronger options would be
  per-service credentials or mutual TLS.
- Sessions are server-side cookies, so every other service must ask
  auth-service who a user is. Signed tokens (JWT) would avoid that call, but
  make logging out and revoking access harder.
- Puzzle answers are single digits, which is why wrong guesses cost lives.

## Acknowledgements

- Puzzle data: Banana Game API by Marc Conrad
  (https://marcconrad.com/uob/banana/).
- Parts of the code were generated with AI assistance (Claude, Anthropic),
  then reviewed by me. Source files carry a comment saying so.
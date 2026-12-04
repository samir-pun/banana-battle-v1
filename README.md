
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

## Banana Battle

Banana Battle is a multiplayer puzzle game I made for CIS046-3 Software for Enterprise. You log in, pick a nickname and an avatar, then create a room or join a friend's. Everyone in the room gets the same banana puzzle and races to solve it. The faster you answer the more points you get, and each wrong guess costs a life (you start with 2 per round).

It's written in Node.js with Express, Socket.IO and SQLite. The puzzles come from Marc Conrad's Banana Game API. I started with one big server and later split it into small services behind a gateway.

## How it fits together
Browser -> gateway (5001) -> auth-service (5002)
                          -> game-service (5004) -> auth-service
                                                 -> puzzle-service (5003) -> Banana API
gateway (5001): the only thing the browser talks to. It serves the files in public/, sets the security headers and passes requests on to the right service (including WebSockets).
auth-service (5002): register, login, logout and "who am I". It has its own SQLite database for users and sessions.
puzzle-service (5003): gets puzzles from the Banana API. The gateway doesn't forward anything to it, so only game-service can reach it.
game-service (5004): rooms, rounds, the timer, lives, points, chat and all the Socket.IO events. Game state is kept in memory.

The services use plain HTTP and JSON. game-service asks auth-service who a cookie belongs to (GET /api/auth/me), and asks puzzle-service for a puzzle (GET /internal/round-puzzle) with a shared secret in the X-Internal-Key header.

## Running it

You need Node.js 20.6 or newer, because the start scripts use --env-file.

bash
npm run install:all

for d in gateway services/auth-service services/puzzle-service services/game-service; do
  cp $d/.env.example $d/.env
done

Then you have to fill in two secrets. Generate a random value with:

bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
Put one value in services/auth-service/.env as SESSION_SECRET.
Put another value in INTERNAL_API_KEY in both services/puzzle-service/.env and services/game-service/.env. It has to be identical in the two files.

Then start everything and open http://localhost:5001:

bash
npm start

npm run dev restarts on changes and npm test runs all the tests. The services only read .env on start-up, so restart after editing it.

## Playing
Create an account or log in.
Choose a nickname and avatar, then either click Play now to make a room or type a room code and click Join a room.
The host clicks Start game and everybody gets the same puzzle.
Type the number you think is the answer. If you get it wrong you lose a life, and with no lives left you have to wait for the next round.
Faster answers give more points. If you solve it after losing a life you only get half.
A round ends when the timer runs out or everyone is finished. After a short pause the next one starts, and at the end a podium shows the final ranking.
There's a chat. Once you've solved the puzzle, your messages only go to other players who have solved it too, so nobody can leak the answer.

## Design notes

## Interoperability

Only services/puzzle-service/src/services/banana.service.js talks to the Banana API. It's a REST call over HTTPS that returns JSON. I check the shape of the response, and I only accept the image URL if it's https and on an allowed host, because I don't want to trust data from outside blindly.

Between my own services I also use HTTP and JSON, so in theory any one of them could be rewritten in another language as long as it keeps the same endpoints. The answer to a puzzle only goes from puzzle-service to game-service and never to the browser until the round is over.

## Events

The browser and game-service talk through Socket.IO events, so the server pushes updates (players, rounds, results, chat) and the browser doesn't have to keep asking. The game itself moves on events and timers: a round begins on startGame, ends when time runs out or everyone has answered, and then a pause timer starts the next round. Every socket connection goes through io.use first, which checks who the user is before any handler runs.

The full list of events is at the bottom.

## Virtual identity
Passwords are hashed with bcrypt and stored in auth-service's SQLite database. The password rules reject passwords that are short, common, repetitive or contain the username.
Logging in sets a signed, httpOnly, sameSite=lax session cookie (and secure in production). The session is stored in SQLite so it survives a restart, and a new session ID is made at login to stop session fixation.
Login always gives the same error message and does a dummy hash comparison, so you can't tell whether a username exists from the message or from how long it takes.
The other services never read sessions themselves. They ask auth-service, so it's the one place that decides who is logged in.
A player's identity always comes from the session and never from something the browser sends. Open sockets are checked against auth-service every 30 seconds, so logging out disconnects them.
## Version control

I first built the whole game as one server, and that version is still in the Git history. I did the move to microservices on a separate microservices branch and merged it with a pull request. The two versions are tagged v1-monolith and v2-microservices.

Each service has its own folder, package.json, tests and .env.example, so I can change and review one part without touching the others. Dependabot (.github/dependabot.yml) checks the npm dependencies of every service weekly.

## Security
The gateway sends a Content-Security-Policy, X-Frame-Options: DENY, X-Content-Type-Options: nosniff and a referrer policy (using helmet). X-Powered-By is turned off everywhere.
Login and register are rate limited per address.
Creating, joining and starting rooms is rate limited per account, and the number of rooms is capped. One account can only be in one room at a time.
Chat is limited to 5 messages per 10 seconds per socket and 120 characters each.
Sockets are re-checked every 30 seconds and cut off after one session lifetime.
puzzle-service has no public routes, and its one endpoint needs the shared X-Internal-Key, which is compared in constant time.
I run npm audit and use Dependabot for vulnerable dependencies.

## Settings

Every service has a .env file, and each one has a .env.example showing the options.

gateway: PORT (5001), AUTH_URL, GAME_URL, BANANA_IMAGE_HOSTS (optional)
auth-service: PORT (5002), SESSION_SECRET (required), TRUST_PROXY (1 because of the gateway), and optional AUTH_MAX_ATTEMPTS, AUTH_WINDOW_MS, DATABASE_PATH
puzzle-service: PORT (5003), INTERNAL_API_KEY (required), BANANA_IMAGE_HOSTS (optional)
game-service: PORT (5004), AUTH_URL, PUZZLE_URL, INTERNAL_API_KEY (required, same as puzzle-service), and optional ROUNDS_PER_GAME, ROUND_DURATION_MS, ROUND_GAP_MS, MAX_ROOMS, ROOM_ACTIONS_PER_WINDOW, START_GAME_PER_WINDOW, SOCKET_REVALIDATE_MS

The game rules are in services/game-service/src/config.js.

## Project structure
gateway/src/server.js            static files, security headers, proxy
services/
  auth-service/                  app, config, middleware (session, rate limit), routes, user service, password rules, tests, data/ (SQLite, not in Git)
  puzzle-service/                server, config, internal key middleware, Banana API client, tests
  game-service/                  server, config, sockets, rooms and game engine, auth and puzzle clients, validators, rate limiter, tests
public/                          html pages, css, js (avatar, auth, game, results, podium, main), avatar images
Socket events

Browser to server: createRoom, joinRoom, startGame, submitAnswer, chatMessage, leaveRoom

Server to browser: roomCreated, roomJoined, playersUpdate, roundStarted, guessResult, playerSolved, roundEnded, gameOver, chatMessage, systemMessage, gameError

## Tests

npm test runs the tests for all three services with Node's built-in test runner, so there are no extra libraries.

auth-service: creating accounts and logging in, password rules, the SQLite session store and the secure cookie settings
game-service: the game engine (rounds, lives, points), rooms, input validation and the rate limiter
puzzle-service: the internal key check and the image URL validation

## Things I'd improve
Rooms live in game-service's memory, so they disappear if it restarts and I can only run one instance. To scale it I'd need something shared like Redis.
auth-service uses SQLite, which is fine for one server but not for several.
The services talk over plain HTTP on localhost. In a real deployment I'd put them on a private network or add TLS, and end HTTPS at the gateway with NODE_ENV=production.
The internal API key is one shared secret. Per-service credentials or mutual TLS would be stronger.
Sessions are cookies stored on the server, so every service has to ask auth-service who a user is. Signed tokens (JWT) would avoid that call, but logging out and revoking access would get harder.
Puzzle answers are single digits, which is why a wrong guess costs a life.

## Acknowledgements
Puzzle data comes from the Banana Game API by Marc Conrad (https://marcconrad.com/uob/banana/).

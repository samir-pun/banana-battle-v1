// game.socket.js - all Socket.IO event handling (event-driven programming).
//
// Events the server LISTENS for:  createRoom, joinRoom, startGame,
//                                 submitAnswer, chatMessage, leaveRoom,
//                                 disconnect
// Events the server EMITS:        roomCreated, roomJoined, playersUpdate,
//                                 systemMessage, chatMessage, gameError, and
//                                 (from the game engine) roundStarted,
//                                 roundEnded, playerSolved, guessResult,
//                                 gameOver
//
// Sockets are authenticated: only logged-in users (valid session) may connect.
// Abuse protection: one account can only be in one room at a time, room
// actions are rate limited per account, the number of rooms is capped, and
// open sockets are re-checked so a logout or expired session disconnects them.
//
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const {
  MAX_PLAYERS_PER_ROOM,
  ROUNDS_PER_GAME,
  MAX_ROOMS,
  ROOM_ACTION_WINDOW_MS,
  ROOM_ACTIONS_PER_WINDOW,
  START_GAME_PER_WINDOW,
  SOCKET_REVALIDATE_MS,
  SOCKET_MAX_LIFETIME_MS
} = require("../config");
const {
  rooms,
  generateRoomCode,
  createRoomState,
  createPlayer,
  getPublicPlayers,
  isUserInRoomElsewhere
} = require("../services/room.service");
const { createGameEngine } = require("../services/game.service");
const { getUserFromCookie } = require("../services/auth.client");
const { validateNickname, validateAvatar } = require("../utils/validators");
const { createRateLimiter } = require("../utils/rateLimiter");

// Chat limits: short messages, and no flooding.
const CHAT_MAX_LENGTH = 120;
const CHAT_WINDOW_MS = 10 * 1000;
const CHAT_MAX_PER_WINDOW = 5;

function registerSocketHandlers(io) {
  // Send the current room state (players, ranking, round) to everyone in a room.
  function broadcastPlayers(roomCode) {
    const room = rooms.get(roomCode);

    if (!room) return;

    io.to(roomCode).emit("playersUpdate", {
      roomCode,
      hostId: room.hostId,
      state: room.state,
      round: room.round,
      totalRounds: ROUNDS_PER_GAME,
      players: getPublicPlayers(room)
    });
  }

  // The game engine: rounds, timer, lives and points.
  const engine = createGameEngine(io, broadcastPlayers);

  // Limits per account (not per socket), so opening more sockets does not help.
  const roomActionLimiter = createRateLimiter({
    windowMs: ROOM_ACTION_WINDOW_MS,
    max: ROOM_ACTIONS_PER_WINDOW
  });
  const startGameLimiter = createRateLimiter({
    windowMs: ROOM_ACTION_WINDOW_MS,
    max: START_GAME_PER_WINDOW
  });

  // True (and tells the player) when they are doing this too often.
  function tooFast(socket, limiter) {
    if (limiter.allow(socket.data.userId)) return false;

    socket.emit("gameError", {
      message: "You are doing that too often. Please wait a moment."
    });
    return true;
  }

  // Disconnect a socket with a reason the browser can show.
  function kick(socket, message) {
    socket.emit("gameError", { message });
    socket.disconnect(true); // fires "disconnect", which removes the player
  }

  // Remove a player from their room; delete the room if it becomes empty.
  function removePlayer(socket) {
    const roomCode = socket.data.roomCode;

    if (!roomCode) return;

    const room = rooms.get(roomCode);
    socket.data.roomCode = null;

    if (!room) return;

    const leaving = room.players.get(socket.id);

    room.players.delete(socket.id);
    socket.leave(roomCode);

    console.log(`Player ${socket.id} left room ${roomCode}`);

    if (room.players.size === 0) {
      engine.stopRoom(room); // cancel its timers before deleting it
      rooms.delete(roomCode);
      console.log(`Room ${roomCode} deleted`);
      return;
    }

    // If the host left, the next player becomes the host.
    if (room.hostId === socket.id) {
      room.hostId = room.players.keys().next().value;
    }

    if (leaving) {
      io.to(roomCode).emit("systemMessage", {
        text: `${leaving.nickname} left the room.`,
        kind: "leave"
      });
    }

    broadcastPlayers(roomCode);

    // The player who left may have been the only one still guessing.
    engine.checkAllDone(room);
  }

  function createRoom(socket, data = {}) {
    if (tooFast(socket, roomActionLimiter)) return;

    const nickname = validateNickname(data.nickname);

    if (!nickname) {
      socket.emit("gameError", {
        message: "Please enter a valid nickname."
      });
      return;
    }

    if (isUserInRoomElsewhere(socket.data.userId, socket.id)) {
      socket.emit("gameError", {
        message: "This account is already in a game in another tab or window."
      });
      return;
    }

    if (rooms.size >= MAX_ROOMS) {
      socket.emit("gameError", {
        message: "The server is full right now. Please try again later."
      });
      return;
    }

    removePlayer(socket);

    const roomCode = generateRoomCode();
    const room = createRoomState(roomCode, socket.id);

    rooms.set(roomCode, room);

    room.players.set(
      socket.id,
      createPlayer(socket, nickname, validateAvatar(data.avatar))
    );

    socket.join(roomCode);
    socket.data.roomCode = roomCode;

    console.log(`${nickname} created room ${roomCode}`);

    socket.emit("roomCreated", { roomCode });
    broadcastPlayers(roomCode);
  }

  function joinRoom(socket, data = {}) {
    if (tooFast(socket, roomActionLimiter)) return;

    const nickname = validateNickname(data.nickname);

    if (!nickname) {
      socket.emit("gameError", {
        message: "Please enter a valid nickname."
      });
      return;
    }

    const roomCode =
      typeof data.roomCode === "string"
        ? data.roomCode.trim().toUpperCase()
        : "";

    if (!roomCode) {
      socket.emit("gameError", {
        message: "Please enter a room code."
      });
      return;
    }

    const room = rooms.get(roomCode);

    if (!room) {
      socket.emit("gameError", {
        message: "Room not found. Check the code and try again."
      });
      return;
    }

    if (
      socket.data.roomCode !== roomCode &&
      room.players.size >= MAX_PLAYERS_PER_ROOM
    ) {
      socket.emit("gameError", {
        message: "This room is full. Try another room."
      });
      return;
    }

    if (socket.data.roomCode === roomCode) {
      socket.emit("roomJoined", { roomCode });
      return;
    }

    if (isUserInRoomElsewhere(socket.data.userId, socket.id)) {
      socket.emit("gameError", {
        message: "This account is already in a game in another tab or window."
      });
      return;
    }

    removePlayer(socket);

    room.players.set(
      socket.id,
      createPlayer(socket, nickname, validateAvatar(data.avatar))
    );

    socket.join(roomCode);
    socket.data.roomCode = roomCode;

    console.log(`${nickname} joined room ${roomCode}`);

    socket.emit("roomJoined", { roomCode });

    // Tell everyone else in the room (not the player who just joined).
    socket.to(roomCode).emit("systemMessage", {
      text: `${nickname} joined the room.`,
      kind: "join"
    });

    broadcastPlayers(roomCode);

    // If a round is already running, send the newcomer the current puzzle.
    engine.syncPlayer(socket, room);
  }

  // A chat message from a player.
  // The sender's name comes from the server-side player record (which was
  // built from the login session), never from the message itself.
  function chat(socket, data) {
    const room = rooms.get(socket.data.roomCode);
    const player = room && room.players.get(socket.id);

    if (!room || !player) return;

    const text = typeof data?.text === "string" ? data.text.trim() : "";

    if (!text) return;

    if (text.length > CHAT_MAX_LENGTH) {
      socket.emit("gameError", {
        message: `Messages can be at most ${CHAT_MAX_LENGTH} characters.`
      });
      return;
    }

    // Rate limit: at most CHAT_MAX_PER_WINDOW messages per window.
    const now = Date.now();
    const recent = (socket.data.chatTimes || []).filter(
      (time) => now - time < CHAT_WINDOW_MS
    );

    if (recent.length >= CHAT_MAX_PER_WINDOW) {
      socket.emit("gameError", {
        message: "You are sending messages too fast. Please slow down."
      });
      return;
    }

    recent.push(now);
    socket.data.chatTimes = recent;

    const message = { id: player.id, nickname: player.nickname, text };

    // While a round is running, a player who has solved the puzzle may only
    // talk to other players who have solved it, so the answer cannot leak.
    const solvedOnly = room.state === "playing" && player.solved;

    if (!solvedOnly) {
      io.to(room.code).emit("chatMessage", message);
      return;
    }

    for (const other of room.players.values()) {
      if (other.solved) {
        io.to(other.id).emit("chatMessage", { ...message, private: true });
      }
    }
  }

  // Authentication for sockets: only logged-in users may connect.
  // This runs once, when the connection is made. The login cookie sent
  // with the connection is checked by auth-service.
  io.use(async (socket, next) => {
    try {
      const user = await getUserFromCookie(socket.request.headers.cookie);

      if (!user) {
        return next(new Error("unauthorized"));
      }

      // Remember WHO this socket is, taken from auth-service,
      // never from anything the browser sends.
      socket.data.userId = user.id;
      socket.data.username = user.username;
      socket.data.cookie = socket.request.headers.cookie; // for the re-check below
      socket.data.connectedAt = Date.now();
      next();
    } catch (error) {
      console.error("Auth service unreachable:", error.message);
      next(new Error("unauthorized"));
    }
  });

  // Register the event listeners for every new connection.
  io.on("connection", (socket) => {
    console.log(`Player connected: ${socket.data.username} (${socket.id})`);

    socket.on("createRoom", (data) => {
      createRoom(socket, data);
    });

    socket.on("joinRoom", (data) => {
      joinRoom(socket, data);
    });

    // Host starts the game (the engine checks that the sender is the host).
    socket.on("startGame", () => {
      if (tooFast(socket, startGameLimiter)) return;
      engine.startGame(socket);
    });

    // A player answers the current puzzle.
    socket.on("submitAnswer", (data) => {
      engine.submitAnswer(socket, data && data.answer);
    });

    // A player sends a chat message.
    socket.on("chatMessage", (data) => {
      chat(socket, data);
    });

    // A player leaves the room on purpose (Leave button).
    socket.on("leaveRoom", () => {
      removePlayer(socket);
    });

    socket.on("disconnect", () => {
      removePlayer(socket);
      console.log("Player disconnected:", socket.id);
    });
  });

  // Re-check every open socket's login. A socket is only authenticated when
  // it connects, so without this it would outlive a logout. Sockets sharing
  // one cookie (same browser) are checked with a single call.
  const loginCheck = setInterval(async () => {
    const byCookie = new Map();

    for (const socket of io.sockets.sockets.values()) {
      const list = byCookie.get(socket.data.cookie) || [];
      list.push(socket);
      byCookie.set(socket.data.cookie, list);
    }

    await Promise.all(
      Array.from(byCookie, async ([cookie, sockets]) => {
        try {
          const user = await getUserFromCookie(cookie);

          for (const socket of sockets) {
            if (!user || user.id !== socket.data.userId) {
              kick(socket, "You were logged out. Please log in again.");
            } else if (
              Date.now() - socket.data.connectedAt >
              SOCKET_MAX_LIFETIME_MS
            ) {
              kick(socket, "Your session expired. Please log in again.");
            }
          }
        } catch (error) {
          // auth-service unreachable: keep players connected, retry next time
          console.error("Login re-check failed:", error.message);
        }
      })
    );
  }, SOCKET_REVALIDATE_MS);
  loginCheck.unref();
}

module.exports = { registerSocketHandlers };
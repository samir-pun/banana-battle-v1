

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


const CHAT_MAX_LENGTH = 120;
const CHAT_WINDOW_MS = 10 * 1000;
const CHAT_MAX_PER_WINDOW = 5;

function registerSocketHandlers(io) {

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


  const engine = createGameEngine(io, broadcastPlayers);


  const roomActionLimiter = createRateLimiter({
    windowMs: ROOM_ACTION_WINDOW_MS,
    max: ROOM_ACTIONS_PER_WINDOW
  });
  const startGameLimiter = createRateLimiter({
    windowMs: ROOM_ACTION_WINDOW_MS,
    max: START_GAME_PER_WINDOW
  });


  function tooFast(socket, limiter) {
    if (limiter.allow(socket.data.userId)) return false;

    socket.emit("gameError", {
      message: "You are doing that too often. Please wait a moment."
    });
    return true;
  }


  function kick(socket, message) {
    socket.emit("gameError", { message });
    socket.disconnect(true);
  }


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


    socket.to(roomCode).emit("systemMessage", {
      text: `${nickname} joined the room.`,
      kind: "join"
    });

    broadcastPlayers(roomCode);


    engine.syncPlayer(socket, room);
  }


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



  io.use(async (socket, next) => {
    try {
      const user = await getUserFromCookie(socket.request.headers.cookie);

      if (!user) {
        return next(new Error("unauthorized"));
      }


      socket.data.userId = user.id;
      socket.data.username = user.username;
      socket.data.cookie = socket.request.headers.cookie;
      socket.data.connectedAt = Date.now();
      next();
    } catch (error) {
      console.error("Auth service unreachable:", error.message);
      next(new Error("unauthorized"));
    }
  });


  io.on("connection", (socket) => {
    console.log(`Player connected: ${socket.data.username} (${socket.id})`);

    socket.on("createRoom", (data) => {
      createRoom(socket, data);
    });

    socket.on("joinRoom", (data) => {
      joinRoom(socket, data);
    });


    socket.on("startGame", () => {
      if (tooFast(socket, startGameLimiter)) return;
      engine.startGame(socket);
    });


    socket.on("submitAnswer", (data) => {
      engine.submitAnswer(socket, data && data.answer);
    });


    socket.on("chatMessage", (data) => {
      chat(socket, data);
    });


    socket.on("leaveRoom", () => {
      removePlayer(socket);
    });

    socket.on("disconnect", () => {
      removePlayer(socket);
      console.log("Player disconnected:", socket.id);
    });
  });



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


          console.error("Login re-check failed:", error.message);
        }
      })
    );
  }, SOCKET_REVALIDATE_MS);
  loginCheck.unref();
}

module.exports = { registerSocketHandlers };
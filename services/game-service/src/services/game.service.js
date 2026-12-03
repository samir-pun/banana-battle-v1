


const {
  ROUNDS_PER_GAME,
  ROUND_DURATION_MS,
  ROUND_GAP_MS,
  LIVES_PER_ROUND,
  MAX_POINTS_PER_ROUND,
  MIN_POINTS_PER_ROUND
} = require("../config");
const { rooms, getPublicPlayers } = require("./room.service");
const { fetchRoundPuzzle } = require("./puzzle.client");



function calculatePoints(msLeft, livesLost) {
  const fractionLeft = Math.min(Math.max(msLeft / ROUND_DURATION_MS, 0), 1);

  let points = Math.max(
    MIN_POINTS_PER_ROUND,
    Math.round(MAX_POINTS_PER_ROUND * fractionLeft)
  );

  if (livesLost >= 1) {
    points = Math.round(points / 2);
  }

  return points;
}



function getRoundResults(room) {
  return Array.from(room.players.values())
    .map((player) => ({
      id: player.id,
      nickname: player.nickname,
      points: player.roundPoints || 0,
      solved: player.solved
    }))
    .sort((a, b) => b.points - a.points);
}

// The engine is created with the things it depends on, so a test can give it
// a fake io and a fake puzzle fetcher (dependency injection).
function createGameEngine(io, broadcastPlayers, fetchPuzzle = fetchRoundPuzzle) {
  function clearTimer(room) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
  }


  function stopRoom(room) {
    clearTimer(room);
  }


  function startGame(socket) {
    const room = rooms.get(socket.data.roomCode);

    if (!room) {
      socket.emit("gameError", { message: "Join a room first." });
      return;
    }

    if (room.hostId !== socket.id) {
      socket.emit("gameError", { message: "Only the host can start the game." });
      return;
    }

    if (room.state !== "waiting" && room.state !== "finished") {
      socket.emit("gameError", { message: "The game is already running." });
      return;
    }

    room.round = 0;

    for (const player of room.players.values()) {
      player.score = 0;
      player.solvedCount = 0;
    }

    startRound(room);
  }

  async function startRound(room) {
    clearTimer(room);

    room.round += 1;
    room.state = "loading";
    room.currentPuzzle = null;


    for (const player of room.players.values()) {
      player.lives = LIVES_PER_ROUND;
      player.solved = false;
      player.wrongGuesses = 0;
      player.roundPoints = 0;
    }

    broadcastPlayers(room.code);

    let puzzle;

    try {
      puzzle = await fetchPuzzle();
    } catch (error) {
      console.error("Round puzzle error:", error.message);

      if (rooms.get(room.code) !== room) return;

      room.state = "waiting";
      room.round = 0;

      io.to(room.code).emit("gameError", {
        message:
          "Could not load a puzzle, so the game was stopped. The host can start again."
      });
      broadcastPlayers(room.code);
      return;
    }


    if (rooms.get(room.code) !== room || room.state !== "loading") return;

    room.state = "playing";
    room.currentPuzzle = {
      image: puzzle.image,
      answer: puzzle.answer,   // stays on the server
      startedAt: Date.now()
    };

    room.timer = setTimeout(() => endRound(room, "timeout"), ROUND_DURATION_MS);


    io.to(room.code).emit("roundStarted", {
      round: room.round,
      totalRounds: ROUNDS_PER_GAME,
      image: puzzle.image,
      durationMs: ROUND_DURATION_MS
    });
    broadcastPlayers(room.code);
  }

  function endRound(room, reason) {
    if (room.state !== "playing") return;

    clearTimer(room);
    room.state = "between";

    const isLastRound = room.round >= ROUNDS_PER_GAME;


    io.to(room.code).emit("roundEnded", {
      round: room.round,
      answer: room.currentPuzzle.answer,
      reason,
      gapMs: ROUND_GAP_MS,
      results: getRoundResults(room),
      isLastRound
    });
    broadcastPlayers(room.code);

    room.timer = setTimeout(() => {
      if (isLastRound) {
        finishGame(room);
      } else {
        startRound(room);
      }
    }, ROUND_GAP_MS);
  }

  function finishGame(room) {
    clearTimer(room);

    room.state = "finished";
    room.currentPuzzle = null;

    io.to(room.code).emit("gameOver", { players: getPublicPlayers(room) });
    broadcastPlayers(room.code);
  }

  // Someone joins while a round is running: send them the current puzzle with
  // the time that is left.
  function syncPlayer(socket, room) {
    if (room.state !== "playing" || !room.currentPuzzle) return;

    const elapsed = Date.now() - room.currentPuzzle.startedAt;

    socket.emit("roundStarted", {
      round: room.round,
      totalRounds: ROUNDS_PER_GAME,
      image: room.currentPuzzle.image,
      durationMs: Math.max(ROUND_DURATION_MS - elapsed, 0)
    });
  }



  function checkAllDone(room) {
    if (room.state !== "playing" || room.players.size === 0) return;

    const everyoneDone = Array.from(room.players.values()).every(
      (player) => player.solved || player.lives <= 0
    );

    if (everyoneDone) {
      endRound(room, "allDone");
    }
  }



  function submitAnswer(socket, rawAnswer) {
    const room = rooms.get(socket.data.roomCode);
    const player = room && room.players.get(socket.id);

    if (!room || !player) return;

    if (room.state !== "playing" || !room.currentPuzzle) {
      socket.emit("gameError", {
        message: "There is no puzzle to answer right now."
      });
      return;
    }

    if (player.solved) return;

    if (player.lives <= 0) {
      socket.emit("gameError", {
        message: "You are out of lives for this round."
      });
      return;
    }


    const answer = String(rawAnswer ?? "").trim();

    if (!/^\d{1,3}$/.test(answer)) {
      socket.emit("gameError", { message: "Please enter a number." });
      return;
    }

    if (answer === room.currentPuzzle.answer) {
      const msLeft =
        ROUND_DURATION_MS - (Date.now() - room.currentPuzzle.startedAt);
      const livesLost = LIVES_PER_ROUND - player.lives;
      const points = calculatePoints(msLeft, livesLost);

      player.solved = true;
      player.score += points;
      player.roundPoints = points;
      player.solvedCount += 1;

      socket.emit("guessResult", {
        correct: true,
        points,
        lives: player.lives
      });
      io.to(room.code).emit("playerSolved", {
        id: player.id,
        nickname: player.nickname
      });
    } else {
      player.lives -= 1;

      socket.emit("guessResult", { correct: false, lives: player.lives });
    }

    broadcastPlayers(room.code);
    checkAllDone(room);
  }

  return {
    startGame,
    submitAnswer,
    checkAllDone,
    syncPlayer,
    stopRoom,
    endRound
  };
}

module.exports = { calculatePoints, createGameEngine };
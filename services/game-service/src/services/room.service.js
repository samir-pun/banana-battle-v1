
const crypto = require("crypto");
const { LIVES_PER_ROUND } = require("../config");


const rooms = new Map();


function generateRoomCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let code;

  do {
    code = Array.from(
      { length: 6 },
      () => characters[crypto.randomInt(characters.length)]
    ).join("");
  } while (rooms.has(code));

  return code;
}


function createRoomState(code, hostId) {
  return {
    code,
    hostId,
    players: new Map(),
    createdAt: Date.now(),
    state: "waiting",
    round: 0,
    currentPuzzle: null
  };
}


function createPlayer(socket, nickname, avatar) {
  return {
    id: socket.id,
    userId: socket.data.userId,
    username: socket.data.username,
    nickname,
    avatar,
    score: 0,
    roundPoints: 0,
    solvedCount: 0,
    lives: LIVES_PER_ROUND,
    solved: false
  };
}



function getPublicPlayers(room) {
  const list = Array.from(room.players.values()).map((player) => ({
    id: player.id,
    nickname: player.nickname,
    avatar: player.avatar,
    score: player.score,
    solvedCount: player.solvedCount,
    lives: player.lives,
    solved: player.solved
  }));

  list.sort(
    (a, b) => b.score - a.score || b.solvedCount - a.solvedCount
  );

  return list.map((player, index) => ({ ...player, rank: index + 1 }));
}


function isUserInRoomElsewhere(userId, socketId) {
  for (const room of rooms.values()) {
    for (const player of room.players.values()) {
      if (player.userId === userId && player.id !== socketId) return true;
    }
  }

  return false;
}










module.exports = {
  rooms,
  generateRoomCode,
  createRoomState,
  createPlayer,
  getPublicPlayers,
  isUserInRoomElsewhere
};
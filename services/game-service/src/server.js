// game-service entry point: HTTP server + Socket.IO + /api/status.
// Sessions are no longer handled here; sockets are authenticated by
// asking auth-service (see sockets/game.socket.js).

const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const { PORT } = require("./config");
const { rooms } = require("./services/room.service");
const { registerSocketHandlers } = require("./sockets/game.socket");

const app = express();
app.disable("x-powered-by");

app.get("/api/status", (req, res) => {
  res.json({
    game: "Banana Battle",
    status: "online",
    rooms: rooms.size
  });
});

const server = http.createServer(app);
const io = new Server(server);

registerSocketHandlers(io);

server.listen(PORT, () => {
  console.log(`Game service running at http://localhost:${PORT}`);
});
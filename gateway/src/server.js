// gateway/src/server.js
// Single entry point for the browser. Serves the front-end files and
// forwards each /api/... path (and the WebSocket) to the right service.
// The gateway does NOT parse request bodies: it just passes them through.

const http = require("http");
const path = require("path");
const express = require("express");
const { createProxyMiddleware } = require("http-proxy-middleware");

const PORT = process.env.PORT || 5001;
const AUTH_URL = process.env.AUTH_URL || "http://localhost:5002";
const PUZZLE_URL = process.env.PUZZLE_URL || "http://localhost:5003";
const GAME_URL = process.env.GAME_URL || "http://localhost:5004";

const app = express();

// Front-end files (public/ is two levels above gateway/src).
app.use(express.static(path.join(__dirname, "..", "..", "public")));

// Helper: forward requests matching `pathFilter` to `target`.
function forward(target, pathFilter, extra = {}) {
  return createProxyMiddleware({
    target,
    pathFilter,
    xfwd: true, // adds X-Forwarded-* so services see the real client IP
    on: {
      error: (err, req, res) => {
        console.error(`[gateway] ${pathFilter} -> ${target} failed:`, err.message);
        // For HTTP requests answer 502; WebSocket errors give a raw socket.
        if (typeof res.writeHead === "function" && !res.headersSent) {
          res.writeHead(502, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Service unavailable" }));
        }
      }
    },
    ...extra
  });
}

app.use(forward(AUTH_URL, "/api/auth"));
app.use(forward(PUZZLE_URL, "/api/puzzle"));
app.use(forward(GAME_URL, "/api/status"));

// Socket.IO (HTTP long-polling + WebSocket upgrade) goes to game-service.
const socketProxy = forward(GAME_URL, "/socket.io", { ws: true });
app.use(socketProxy);

const server = http.createServer(app);
server.on("upgrade", socketProxy.upgrade); // needed for WebSocket proxying

server.listen(PORT, () => {
  console.log(`Gateway running at http://localhost:${PORT}`);
});
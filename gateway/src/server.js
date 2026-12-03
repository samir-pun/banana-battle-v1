// gateway/src/server.js
// Single entry point for the browser. Serves the front-end files and
// forwards each /api/... path (and the WebSocket) to the right service.
// The gateway does NOT parse request bodies: it just passes them through.
// Security headers come from the "helmet" library (https://helmetjs.github.io/).
// Code generated with AI assistance (Claude, Anthropic), then reviewed by me.

const http = require("http");
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const { createProxyMiddleware } = require("http-proxy-middleware");

const PORT = process.env.PORT || 5001;
const AUTH_URL = process.env.AUTH_URL || "http://localhost:5002";
const GAME_URL = process.env.GAME_URL || "http://localhost:5004";
const IS_PRODUCTION = process.env.NODE_ENV === "production";

// Puzzle images come from the Banana API's own hosts. Keep this list in
// sync with BANANA_IMAGE_HOSTS in puzzle-service, which checks every URL.
const IMAGE_HOSTS = (
  process.env.BANANA_IMAGE_HOSTS || "www.sanfoh.com,marcconrad.com,www.marcconrad.com"
)
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean)
  .map((host) => `https://${host}`);

const app = express();

app.disable("x-powered-by");

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],                       // no inline scripts
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", ...IMAGE_HOSTS],
        connectSrc: ["'self'"],                      // fetch + Socket.IO to our own origin
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],                  // clickjacking: nobody may frame us
        // Only upgrade to HTTPS when deployed; on http://localhost it breaks Safari.
        upgradeInsecureRequests: IS_PRODUCTION ? [] : null
      }
    },
    frameguard: { action: "deny" },                  // older-browser clickjacking header
    referrerPolicy: { policy: "no-referrer" }
    // X-Content-Type-Options: nosniff is on by default in helmet.
  })
);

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
app.use(forward(GAME_URL, "/api/status"));

// Socket.IO (HTTP long-polling + WebSocket upgrade) goes to game-service.
const socketProxy = forward(GAME_URL, "/socket.io", { ws: true });
app.use(socketProxy);

const server = http.createServer(app);
server.on("upgrade", socketProxy.upgrade); // needed for WebSocket proxying

server.listen(PORT, () => {
  console.log(`Gateway running at http://localhost:${PORT}`);
});
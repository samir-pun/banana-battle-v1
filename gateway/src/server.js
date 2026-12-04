

const http = require("http");
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const { createProxyMiddleware } = require("http-proxy-middleware");

const PORT = process.env.PORT || 5001;
const AUTH_URL = process.env.AUTH_URL || "http://localhost:5002";
const GAME_URL = process.env.GAME_URL || "http://localhost:5004";
const IS_PRODUCTION = process.env.NODE_ENV === "production";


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
        scriptSrc: ["'self'"],                      
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", ...IMAGE_HOSTS],
        connectSrc: ["'self'"],                     
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],                  
        
        upgradeInsecureRequests: IS_PRODUCTION ? [] : null
      }
    },
    frameguard: { action: "deny" },                 
    referrerPolicy: { policy: "no-referrer" }
    
  })
);


app.use(express.static(path.join(__dirname, "..", "..", "public")));


function forward(target, pathFilter, extra = {}) {
  return createProxyMiddleware({
    target,
    pathFilter,
    xfwd: true, 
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


const socketProxy = forward(GAME_URL, "/socket.io", { ws: true });
app.use(socketProxy);

const server = http.createServer(app);
server.on("upgrade", socketProxy.upgrade); 

server.listen(PORT, () => {
  console.log(`Gateway running at http://localhost:${PORT}`);
});
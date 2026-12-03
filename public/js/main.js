

const socket = io();

const nickname = document.getElementById("nickname");
const roomCodeInput = document.getElementById("roomCode");
const message = document.getElementById("message");


function getNickname() {
  const name = nickname?.value.trim();

  if (!name) {
    if (message) {
      message.textContent = "Please enter a nickname first.";
    }

    nickname?.focus();
    return null;
  }

  return name;
}

document.getElementById("playBtn")?.addEventListener("click", (event) => {
  event.preventDefault();

  const name = getNickname();
  if (!name) return;

  if (!socket.connected) {
    message.textContent = "Connecting to the server. Please wait...";
    return;
  }

  message.textContent = "Creating your room...";

  socket.emit("createRoom", {
    nickname: name,
    avatar: getSelectedAvatar()
  });
});

document.getElementById("joinBtn")?.addEventListener("click", (event) => {
  event.preventDefault();

  const name = getNickname();
  if (!name) return;

  const code = roomCodeInput?.value.trim().toUpperCase();

  if (!code) {
    message.textContent = "Please enter a room code.";
    roomCodeInput?.focus();
    return;
  }

  if (!socket.connected) {
    message.textContent = "Connecting to the server. Please wait...";
    return;
  }

  message.textContent = "Joining room...";

  socket.emit("joinRoom", {
    nickname: name,
    avatar: getSelectedAvatar(),
    roomCode: code
  });
});



socket.on("roomCreated", ({ roomCode }) => {
  if (message) {
    message.textContent = `Room ${roomCode} created!`;
  }

  startGame(roomCode);
});

socket.on("roomJoined", ({ roomCode }) => {
  if (message) {
    message.textContent = `Joined room ${roomCode}!`;
  }

  startGame(roomCode);
});


socket.on("playersUpdate", handlePlayersUpdate);
socket.on("roundStarted", handleRoundStarted);
socket.on("roundEnded", handleRoundEnded);
socket.on("guessResult", handleGuessResult);
socket.on("playerSolved", handlePlayerSolved);

socket.on("chatMessage", handleChatMessage);
socket.on("systemMessage", handleSystemMessage);



socket.on("gameError", ({ message: errorMessage }) => {
  const text = errorMessage || "Something went wrong.";

  if (gameScreen) {
    showGameError(text);
  } else if (message) {
    message.textContent = text;
  }
});

socket.on("connect", () => {
  console.log("Connected to Banana Battle server:", socket.id);
});


socket.on("connect_error", (error) => {
  if (error.message === "unauthorized") {
    window.location.href = "/login.html";
  }
});

socket.on("disconnect", () => {
  if (message) {
    message.textContent = "Connection lost. Reconnecting...";
  }
});



renderAvatar();


async function requireLogin() {
  try {
    const response = await fetch("/api/auth/me");

    if (!response.ok) {
      window.location.href = "/login.html";
      return;
    }

    const user = await response.json();


    nickname.value = user.username;

    const logoutBtn = document.getElementById("logoutBtn");
    logoutBtn.hidden = false;

    logoutBtn.addEventListener("click", async () => {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login.html";
    });
  } catch (error) {
    window.location.href = "/login.html";
  }
}

requireLogin();
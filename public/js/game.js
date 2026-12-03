

const MAX_LIVES = 2;

let gameScreen = null;
let screenPromise = null;
let gameTemplate = null;
let currentRoomCode = null;
let lastRoomState = null;
let currentRound = null;
let roundEndsAt = 0;
let clockTimer = null;
let gapTimer = null;

function el(id) {
  return document.getElementById(id);
}




async function buildGameScreen() {
  if (!gameTemplate) {
    const response = await fetch("game.html");

    if (!response.ok) {
      throw new Error("Could not load the game screen.");
    }

    gameTemplate = await response.text();
  }

  const doc = new DOMParser().parseFromString(gameTemplate, "text/html");
  const screen = doc.getElementById("gameScreen");

  if (!screen) {
    throw new Error("The game screen file is missing its layout.");
  }



  screen.querySelector("#gsPlayers").replaceChildren();
  screen.querySelector("#gsMessages").replaceChildren();

  document.body.appendChild(screen);
  gameScreen = screen;

  el("gsLeaveBtn").addEventListener("click", leaveGame);
  el("gsStartBtn").addEventListener("click", () => {
    socket.emit("startGame");
  });



  el("gsAnswerForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const input = el("gsAnswer");
    const value = input.value.trim();

    if (value === "") return;

    socket.emit("submitAnswer", { answer: value });
    input.value = "";
  });



  el("gsChatForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const input = el("gsChatInput");
    const value = input.value.trim();

    if (value === "") return;

    socket.emit("chatMessage", { text: value });
    input.value = "";
  });

  updateAnswerControls();

  return screen;
}

function loadGameScreen() {
  if (!screenPromise) {
    screenPromise = buildGameScreen().catch((error) => {
      screenPromise = null;
      throw error;
    });
  }

  return screenPromise;
}




function setStatus(text, kind = "") {
  const hint = el("gsHint");

  hint.textContent = text;
  hint.className = kind ? `gs-hint gs-hint-${kind}` : "gs-hint";
}

// Add a line to the feed on the right. textContent only, never HTML.
function addMessage(text, className = "") {
  const box = el("gsMessages");

  if (!box) return;

  const line = document.createElement("div");
  line.className = className ? `gs-msg ${className}` : "gs-msg";
  line.textContent = text;

  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}


function handleChatMessage(data) {
  if (!gameScreen) return;

  const box = el("gsMessages");
  const line = document.createElement("div");
  const name = document.createElement("strong");

  line.className = data.private ? "gs-msg gs-msg-private" : "gs-msg";
  name.textContent = data.id === socket.id ? "You" : data.nickname;


  line.append(name, document.createTextNode(`: ${data.text}`));

  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}


function handleSystemMessage(data) {
  addMessage(data.text, data.kind === "leave" ? "gs-msg-left" : "gs-msg-system");
}



function updateAnswerControls() {
  if (!gameScreen) return;

  const input = el("gsAnswer");
  const button = el("gsGuessBtn");

  const me =
    lastRoomState &&
    lastRoomState.players.find((player) => player.id === socket.id);

  const canAnswer = Boolean(currentRound && me && !me.solved && me.lives > 0);

  input.disabled = !canAnswer;
  button.disabled = !canAnswer;

  if (canAnswer) {
    input.placeholder = "Your answer";
  } else if (me && me.solved) {
    input.placeholder = "You solved it!";
  } else if (currentRound && me && me.lives <= 0) {
    input.placeholder = "Out of lives";
  } else {
    input.placeholder = "Waiting...";
  }
}



function buildPlayerRow(player, state) {
  const row = document.createElement("div");
  row.className = "gs-player";

  if (player.solved) row.classList.add("gs-solved");
  if (player.id === socket.id) row.classList.add("gs-you");

  if (state === "playing" && !player.solved && player.lives <= 0) {
    row.classList.add("gs-out");
  }

  const rank = document.createElement("span");
  rank.className = "gs-rank";
  rank.textContent = `#${player.rank}`;


  const avatar = document.createElement("div");
  avatar.className = "gs-avatar";

  for (const feature of ["color", "eyes", "mouth"]) {
    const layer = document.createElement("div");
    layer.className = `avatar-layer avatar-${feature}`;
    setSpritePosition(layer, player.avatar[feature]);
    avatar.appendChild(layer);
  }

  const info = document.createElement("div");
  info.className = "gs-player-info";

  const name = document.createElement("div");
  name.className = "gs-name";
  name.textContent =
    player.id === socket.id ? `${player.nickname} (You)` : player.nickname;

  const points = document.createElement("div");
  points.className = "gs-points";
  points.textContent = `${player.score} points`;

  info.append(name, points);

  const hearts = document.createElement("div");
  hearts.className = "gs-hearts";

  for (let i = 0; i < MAX_LIVES; i++) {
    const heart = document.createElement("span");
    heart.className = "gs-heart";

    if (i >= player.lives) heart.classList.add("gs-heart-lost");

    heart.textContent = "♥";
    hearts.appendChild(heart);
  }

  row.append(rank, avatar, info, hearts);
  return row;
}

function renderPlayers(data) {
  const list = el("gsPlayers");

  list.replaceChildren();

  for (const player of data.players) {
    list.appendChild(buildPlayerRow(player, data.state));
  }
}




function stopClock() {
  clearInterval(clockTimer);
  clockTimer = null;
}

function stopGapTimer() {
  clearInterval(gapTimer);
  gapTimer = null;
}

function updateClock() {
  const secondsLeft = Math.max(
    0,
    Math.ceil((roundEndsAt - Date.now()) / 1000)
  );
  const timer = el("gsTimer");

  timer.textContent = String(secondsLeft);
  timer.classList.toggle("gs-urgent", secondsLeft <= 5);

  if (secondsLeft <= 0) stopClock();
}

function startClock() {
  stopClock();
  updateClock();
  clockTimer = setInterval(updateClock, 200);
}



function showPuzzle() {
  if (!gameScreen || !currentRound) return;

  const puzzle = el("gsPuzzle");

  puzzle.src = currentRound.image;
  puzzle.hidden = false;
  el("gsPlaceholder").hidden = true;
  el("gsOverlay").hidden = true;

  setStatus(`Solve it! You have ${MAX_LIVES} lives.`);
  startClock();
  updateAnswerControls();

  const input = el("gsAnswer");

  if (!input.disabled) input.focus();
}

function clearPuzzle() {
  el("gsPuzzle").hidden = true;
  el("gsPuzzle").removeAttribute("src");
  el("gsPlaceholder").hidden = false;
}

// Called by main.js on "roundStarted". It can arrive before the screen has
// finished loading, so it is stored and shown once the screen is ready.
function handleRoundStarted(data) {
  stopGapTimer();

  currentRound = data;
  roundEndsAt = Date.now() + data.durationMs;

  addMessage(`Round ${data.round} of ${data.totalRounds} started!`, "gs-msg-system");
  showPuzzle();
}




function handleRoundEnded(data) {
  currentRound = null;
  stopClock();
  stopGapTimer();

  if (!gameScreen) return;

  const timer = el("gsTimer");
  timer.textContent = "0";
  timer.classList.remove("gs-urgent");

  setStatus("Round over");
  updateAnswerControls();
  addMessage(`Round ${data.round} over. The answer was ${data.answer}.`, "gs-msg-system");

  el("gsOverlayTitle").textContent =
    data.reason === "allDone" ? "Everyone is done!" : "Time's up!";
  el("gsStartBtn").hidden = true;
  el("gsOverlay").hidden = false;
  renderRoundResults(data.results);

  let secondsLeft = Math.ceil(data.gapMs / 1000);
  const nextLabel = data.isLastRound ? "Final results" : "Next round";

  function drawCountdown() {
    el("gsOverlayText").textContent =
      `The answer was ${data.answer}. ${nextLabel} in ${secondsLeft}...`;
  }

  drawCountdown();

  gapTimer = setInterval(() => {
    secondsLeft -= 1;

    if (secondsLeft <= 0) {
      stopGapTimer();
      return;
    }

    drawCountdown();
  }, 1000);
}





function handleGuessResult(data) {
  if (!gameScreen) return;

  if (data.correct) {
    setStatus(`Correct! +${data.points} points`, "good");
  } else if (data.lives > 0) {
    setStatus(`Wrong! ${data.lives} life left.`, "bad");
  } else {
    setStatus("Wrong! You are out of lives for this round.", "bad");
  }
}



function handlePlayerSolved(data) {
  if (!gameScreen) return;

  const who = data.id === socket.id ? "You" : data.nickname;

  addMessage(`${who} solved it!`, "gs-msg-solved");
}


function showGameError(text) {
  setStatus(text, "bad");
}



function renderOverlay(data) {
  const overlay = el("gsOverlay");
  const title = el("gsOverlayTitle");
  const text = el("gsOverlayText");
  const startBtn = el("gsStartBtn");



  if (data.state === "between") {
    if (overlay.hidden) {
      title.textContent = "Round over";
      text.textContent = "The next round starts in a moment...";
      startBtn.hidden = true;
      overlay.hidden = false;
    }

    return;
  }

  hideRoundResults();
  hidePodium();

  if (data.state === "playing") {
    overlay.hidden = true;
    return;
  }

  // waiting, loading or finished: no puzzle is on screen.
  stopClock();
  clearPuzzle();
  overlay.hidden = false;

  const timer = el("gsTimer");
  timer.textContent = "--";
  timer.classList.remove("gs-urgent");
  setStatus("Solve the banana puzzle");

  if (data.state === "loading") {
    title.textContent = "Get ready!";
    text.textContent = "Loading the next puzzle...";
    startBtn.hidden = true;
    return;
  }

  const isHost = data.hostId === socket.id;

  if (data.state === "finished") {
    const winner = data.players[0];

    title.textContent = "Game finished!";
    renderPodium(data);
    overlay.hidden = true;
    text.textContent = winner
      ? `Winner: ${winner.nickname} with ${winner.score} points. `
      : "";
  } else {
    title.textContent = "Waiting for players";
    text.textContent = "";
  }

  text.textContent += isHost
    ? `Room code: ${data.roomCode}. Share it with your friends, then start.`
    : `Room code: ${data.roomCode}. Waiting for the host to start the game.`;

  startBtn.hidden = !isHost;
  startBtn.textContent = data.state === "finished" ? "Play again" : "Start game";
}

function renderRoomState(data) {
  if (!gameScreen) return;

  el("gsRoom").textContent = `Room ${data.roomCode}`;
  el("gsRound").textContent =
    data.round > 0
      ? `Round ${data.round} of ${data.totalRounds}`
      : "Waiting to start";

  renderPlayers(data);
  renderOverlay(data);
  updateAnswerControls();
}

// Called by main.js on every "playersUpdate" event. The update can arrive
// before the screen has finished loading, so it is stored and drawn later.
function handlePlayersUpdate(data) {
  lastRoomState = data;
  renderRoomState(data);
}

// --------------------------------------------------
// ENTER AND LEAVE
// --------------------------------------------------

// Called by main.js when a room is created or joined.
async function startGame(code) {
  currentRoomCode = code;

  try {
    await loadGameScreen();

    if (lastRoomState) {
      renderRoomState(lastRoomState);
    }

    // Joined while a round was already running.
    if (currentRound) {
      showPuzzle();
    }
  } catch (error) {
    if (message) {
      message.textContent = error.message;
    }
  }
}

function leaveGame() {
  socket.emit("leaveRoom");

  stopClock();
  stopGapTimer();

  if (gameScreen) {
    gameScreen.remove();
  }

  gameScreen = null;
  screenPromise = null;
  lastRoomState = null;
  currentRound = null;
  currentRoomCode = null;

  if (message) {
    message.textContent = "You left the room.";
  }
}
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const SCALE = 40;

/* Input mapping */
const inputs = {
  playerA: { left: false, right: false, jump: false },
  playerB: { left: false, right: false, jump: false }
};

window.addEventListener("keydown", e => handleKey(e, true));
window.addEventListener("keyup", e => handleKey(e, false));

function handleKey(e, pressed) {
  switch (e.key) {
    // Player A (Arrow keys)
    case "ArrowLeft": inputs.playerA.left = pressed; break;
    case "ArrowRight": inputs.playerA.right = pressed; break;
    case "ArrowUp": inputs.playerA.jump = pressed; break;

    // Player B (WASD)
    case "a": inputs.playerB.left = pressed; break;
    case "d": inputs.playerB.right = pressed; break;
    case "w": inputs.playerB.jump = pressed; break;
  }

  sendInputs();
}

function sendInputs() {
  for (const playerId in inputs) {
    fetch("/input", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId, input: inputs[playerId] })
    });
  }
}

async function fetchState() {
  const res = await fetch("/state");
  return res.json();
}

function draw(state) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const e of state.entities) {
    switch (e.type) {
      case "player": ctx.fillStyle = "green"; break;
      case "wall": ctx.fillStyle = "gray"; break;
      case "lava": ctx.fillStyle = "red"; break;
      case "block": ctx.fillStyle = "brown"; break;
      case "platform": ctx.fillStyle = "blue"; break;
      case "goal": ctx.fillStyle = "gold"; break;
      default: ctx.fillStyle = "white";
    }

    ctx.fillRect(
      e.x * SCALE,
      canvas.height - (e.y + e.height) * SCALE,
      e.width * SCALE,
      e.height * SCALE
    );
  }
}

async function loop() {
  const state = await fetchState();
  draw(state);
  requestAnimationFrame(loop);
}

loop();

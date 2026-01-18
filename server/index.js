import express from "express";
import { Game } from "./game/Game.js";

const app = express();
const PORT = 3000;

app.use(express.json());

const game = new Game();
game.start();

/* Serve game state */
app.get("/state", (req, res) => {
  res.json(game.world.serialize());
});

/* Receive input */
app.post("/input", (req, res) => {
  const { playerId, input } = req.body;
  game.world.setInput(playerId, input);
  res.sendStatus(200);
});

/* Serve client files */
app.use(express.static("client"));

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

import { TICK_RATE, DT, GAME_STATE } from "./constants.js";
import { LevelLoader } from "./LevelLoader.js";
import { World } from "./World.js";

export class Game {
  constructor() {
    this.state = GAME_STATE.PLAYING;
    this.level = LevelLoader.load("level1.json");
    this.world = new World(this.level);
    this.tick = 0;
  }

  start() {
    console.log("Game started");

    this.interval = setInterval(() => {
      this.update();
    }, 1000 / TICK_RATE);
  }

  update() {
    if (this.state !== GAME_STATE.PLAYING) return;

    const [playerA, playerB] = this.world.entities.filter(e => e.type === "player");

    // Temporary test inputs
    playerA.input.right = true;
    playerB.input.left = true;


    this.world.update(DT);

    if (this.world.checkLoss()) {
      this.state = GAME_STATE.LOST;
      console.log("Level Failed");
    }

    if (this.world.checkWin()) {
      this.state = GAME_STATE.WON;
      console.log("Level Completed");
    }

    this.tick++;
  }
}

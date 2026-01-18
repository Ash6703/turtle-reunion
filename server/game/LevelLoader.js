import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { Player } from "../entities/Player.js";
import { Wall } from "../entities/Wall.js";
import { Lava } from "../entities/Lava.js";
import { Block } from "../entities/Block.js";
import { Button } from "../entities/Button.js";
import { Platform } from "../entities/Platform.js";
import { Goal } from "../entities/Goal.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class LevelLoader {
  static load(filename) {
    const filePath = path.join(__dirname, "../levels", filename);
    const data = JSON.parse(fs.readFileSync(filePath));

    const entities = [];

    // Players
    entities.push(new Player("playerA", data.players.playerA.spawn));
    entities.push(new Player("playerB", data.players.playerB.spawn));

    // World entities
    for (const e of data.entities) {
      switch (e.type) {
        case "wall": entities.push(new Wall(e)); break;
        case "lava": entities.push(new Lava(e)); break;
        case "block": entities.push(new Block(e)); break;
        case "button": entities.push(new Button(e)); break;
        case "platform": entities.push(new Platform(e)); break;
        case "goal": entities.push(new Goal(e)); break;
      }
    }

    return {
      gravity: data.world.gravity,
      entities
    };
  }
}

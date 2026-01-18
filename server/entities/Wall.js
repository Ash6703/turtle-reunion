import { Entity } from "./Entity.js";

export class Wall extends Entity {
  constructor(data) {
    super(data);
    this.type = "wall";
    this.solid = true;
  }
}

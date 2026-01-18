import { Entity } from "./Entity.js";

export class Lava extends Entity {
  constructor(data) {
    super(data);
    this.type = "lava";
  }
}

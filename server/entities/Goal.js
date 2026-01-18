import { Entity } from "./Entity.js";

export class Goal extends Entity {
  constructor(data) {
    super(data);
    this.type = "goal";
  }
}

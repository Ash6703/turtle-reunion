import { Entity } from "./Entity.js";

export class Block extends Entity {
  constructor(data) {
    super(data);
    this.type = "block";
    this.solid = true;
    this.pushable = true;

    this.vx = 0;
    this.vy = 0;
  }

  update(dt, world) {
    // gravity
    this.vy += world.gravity * dt;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // simple damping
    this.vx *= 0.9;
  }

  onCollision(other) {
    // stop falling when hitting solid ground
    if (other.solid && other.y + other.height <= this.y) {
      this.vy = 0;
      this.y = other.y + other.height;
    }
  }
}

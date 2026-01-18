import { Entity } from "./Entity.js";
import { InputState } from "../game/InputState.js";

export class Player extends Entity {
  constructor(id, spawn) {
    super({ x: spawn.x, y: spawn.y, width: 1, height: 1 });

    this.id = id;
    this.type = "player";
    this.solid = true;

    this.vx = 0;
    this.vy = 0;

    this.speed = 8;
    this.jumpVelocity = 14;
    this.onGround = false;

    this.dead = false;
    this.input = new InputState();
  }

  update(dt, world) {
    // Horizontal movement (air control allowed)
    if (this.input.left) this.vx = -this.speed;
    else if (this.input.right) this.vx = this.speed;
    else this.vx = 0;

    // Jump
    if (this.input.jump && this.onGround) {
      this.vy = this.jumpVelocity;
      this.onGround = false;
    }

    // Gravity
    this.vy += world.gravity * dt;

    // Integrate
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.onGround = false;
  }

  onCollision(other) {
    if (other.type === "lava") {
      this.dead = true;
      return;
    }

    if (!other.solid) return;

    // Simple vertical collision resolution
    if (this.vy < 0 && this.y <= other.y + other.height) {
      this.y = other.y + other.height;
      this.vy = 0;
      this.onGround = true;
    }

    // Block pushing
    if (other.type === "block") {
      other.vx += this.vx * 0.5;
    }
  }
}

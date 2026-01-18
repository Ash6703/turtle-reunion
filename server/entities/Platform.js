import { Entity } from "./Entity.js";

export class Platform extends Entity {
  constructor(data) {
    super({
      x: data.startPosition.x,
      y: data.startPosition.y,
      width: data.width,
      height: data.height
    });

    this.type = "platform";
    this.id = data.id;
    this.solid = true;

    this.start = data.startPosition;
    this.end = data.endPosition;
    this.speed = data.speed;

    this.active = false;
  }

  setActive(active) {
    this.active = active;
  }

  update(dt) {
    const target = this.active ? this.end : this.start;

    const dx = target.x - this.x;
    const dy = target.y - this.y;

    const dist = Math.hypot(dx, dy);
    if (dist < 0.01) return;

    const vx = (dx / dist) * this.speed;
    const vy = (dy / dist) * this.speed;

    this.x += vx * dt;
    this.y += vy * dt;
  }
}

import { Entity } from "./Entity.js";

export class Button extends Entity {
  constructor(data) {
    super(data);
    this.type = "button";
    this.controls = data.controls || [];
    this.pressed = false;
  }

  update(_, world) {
    const wasPressed = this.pressed;

    this.pressed = world.entities.some(e =>
      e.solid && this.intersects(e)
    );

    if (this.pressed !== wasPressed) {
      for (const id of this.controls) {
        const platform = world.entities.find(
          e => e.type === "platform" && e.id === id
        );
        if (platform) {
          platform.setActive(this.pressed);
        }
      }
    }
  }
}

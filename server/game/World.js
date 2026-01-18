export class World {
  constructor(level) {
    this.entities = level.entities;
    this.gravity = level.gravity;
  }

  setInput(playerId, input) {
    const player = this.entities.find(
      e => e.type === "player" && e.id === playerId
    );
    if (player) {
      Object.assign(player.input, input);
    }
  }

  update(dt) {
    for (const e of this.entities) {
      if (e.update) e.update(dt, this);
    }

    this.resolveCollisions();
  }

  resolveCollisions() {
    for (let i = 0; i < this.entities.length; i++) {
      for (let j = i + 1; j < this.entities.length; j++) {
        const a = this.entities[i];
        const b = this.entities[j];

        if (!a.solid || !b.solid) continue;
        if (a.intersects(b)) {
          a.onCollision(b);
          b.onCollision(a);
        }
      }
    }
  }

  serialize() {
    return {
      entities: this.entities.map(e => ({
        type: e.type,
        id: e.id,
        x: e.x,
        y: e.y,
        width: e.width,
        height: e.height
      }))
    };
  }

  checkLoss() {
    return this.entities.some(e => e.type === "player" && e.dead);
  }

  checkWin() {
    const goal = this.entities.find(e => e.type === "goal");
    if (!goal) return false;

    const players = this.entities.filter(e => e.type === "player");
    return players.every(p => goal.contains(p));
  }
}

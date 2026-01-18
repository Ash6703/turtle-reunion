export class Entity {
  constructor({ x, y, width, height }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.solid = false;
    this.type = "entity";
  }

  intersects(other) {
    return !(
      this.x + this.width < other.x ||
      this.x > other.x + other.width ||
      this.y + this.height < other.y ||
      this.y > other.y + other.height
    );
  }

  contains(other) {
    return (
      other.x >= this.x &&
      other.x + other.width <= this.x + this.width &&
      other.y >= this.y &&
      other.y + other.height <= this.y + this.height
    );
  }

  onCollision(_) {}
}

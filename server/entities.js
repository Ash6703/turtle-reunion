// Entity definitions for Turtle Reunion

class Entity {
    constructor(type, x, y, width, height) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.id = Math.random().toString(36).substr(2, 9);
    }

    getBounds() {
        return {
            left: this.x,
            right: this.x + this.width,
            top: this.y,
            bottom: this.y + this.height
        };
    }

    intersects(other) {
        const a = this.getBounds();
        const b = other.getBounds();
        return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    }
}

class Player extends Entity {
    constructor(x, y, playerNumber) {
        super('player', x, y, 40, 40);
        this.playerNumber = playerNumber;
        this.velocityX = 0;
        this.velocityY = 0;
        this.onGround = false;
        this.speed = 200; // pixels per second
        this.jumpVelocity = -500; // negative is up
        this.gravity = 1200; // pixels per second squared
        
        // Direction tracking for sprites
        // Player 1 starts facing left, Player 2 starts facing right
        this.direction = playerNumber === 1 ? 'left' : 'right';
    }

    update(deltaTime, input) {
        // Handle horizontal movement and update direction
        this.velocityX = 0;
        if (input.left) {
            this.velocityX = -this.speed;
            this.direction = 'left'; // Update direction when moving left
        }
        if (input.right) {
            this.velocityX = this.speed;
            this.direction = 'right'; // Update direction when moving right
        }
        // Direction stays the same when not moving horizontally

        // Handle jumping
        if (input.jump && this.onGround) {
            this.velocityY = this.jumpVelocity;
            this.onGround = false;
        }

        // Apply gravity
        this.velocityY += this.gravity * deltaTime;

        // Update position
        this.x += this.velocityX * deltaTime;
        this.y += this.velocityY * deltaTime;
    }
}

class Wall extends Entity {
    constructor(x, y, width, height) {
        super('wall', x, y, width, height);
    }
}

class Lava extends Entity {
    constructor(x, y, width, height) {
        super('lava', x, y, width, height);
    }
}

class Block extends Entity {
    constructor(x, y, width = 40, height = 40) {
        super('block', x, y, width, height);
        this.velocityX = 0;
        this.velocityY = 0;
        this.onGround = false;
        this.gravity = 1200;
    }

    update(deltaTime) {
        // Apply gravity
        this.velocityY += this.gravity * deltaTime;

        // Update position
        this.x += this.velocityX * deltaTime;
        this.y += this.velocityY * deltaTime;

        // Apply friction to horizontal movement (don't reset to 0 immediately)
        this.velocityX *= 0.8; // Friction - gradually slow down
        if (Math.abs(this.velocityX) < 5) {
            this.velocityX = 0; // Stop when very slow
        }
    }
}

class Button extends Entity {
    constructor(x, y, width = 50, height = 10) {
        super('button', x, y, width, height);
        this.pressed = false;
        this.linkedPlatforms = [];
    }

    checkPressed(entities) {
        this.pressed = false;
        for (const entity of entities) {
            if ((entity.type === 'player' || entity.type === 'block')) {
                // Check if entity is standing on top of the button
                const entityBottom = entity.y + entity.height;
                const buttonTop = this.y;
                const buttonBottom = this.y + this.height;
                
                // Entity is on the button if:
                // 1. It overlaps horizontally with the button
                // 2. Its bottom is close to or on the button's top surface
                const horizontalOverlap = entity.x < this.x + this.width && entity.x + entity.width > this.x;
                const onTopOfButton = entityBottom >= buttonTop && entityBottom <= buttonBottom + 10;
                
                if (horizontalOverlap && onTopOfButton) {
                    this.pressed = true;
                    break;
                }
            }
        }
    }
}

class Lever extends Entity {
    constructor(x, y, width = 20, height = 40) {
        super('lever', x, y, width, height);
        this.state = false; // false = A, true = B
        this.linkedPlatforms = [];
    }

    toggle() {
        this.state = !this.state;
    }
}

class Platform extends Entity {
    constructor(x, y, width, height, positionA, positionB) {
        super('platform', x, y, width, height);
        this.positionA = positionA;
        this.positionB = positionB;
        this.targetPosition = positionA;
        this.speed = 100; // pixels per second
        this.carriedEntities = [];
    }

    update(deltaTime) {
        const dx = this.targetPosition.x - this.x;
        const dy = this.targetPosition.y - this.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > 1) {
            const moveDistance = this.speed * deltaTime;
            const ratio = Math.min(moveDistance / distance, 1);
            
            const oldX = this.x;
            const oldY = this.y;
            
            this.x += dx * ratio;
            this.y += dy * ratio;

            // Move carried entities
            const deltaX = this.x - oldX;
            const deltaY = this.y - oldY;
            
            for (const entity of this.carriedEntities) {
                entity.x += deltaX;
                entity.y += deltaY;
            }
        }
    }

    setTarget(usePositionB) {
        this.targetPosition = usePositionB ? this.positionB : this.positionA;
    }
}

class GoalArea extends Entity {
    constructor(x, y, width, height) {
        super('goal', x, y, width, height);
    }

    containsPlayer(player) {
        return this.intersects(player);
    }
}

module.exports = {
    Entity,
    Player,
    Wall,
    Lava,
    Block,
    Button,
    Lever,
    Platform,
    GoalArea
};

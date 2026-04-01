// Physics engine for Turtle Reunion

class PhysicsEngine {
    constructor() {
        this.entities = [];
    }

    addEntity(entity) {
        this.entities.push(entity);
    }

    removeEntity(entity) {
        const index = this.entities.indexOf(entity);
        if (index > -1) {
            this.entities.splice(index, 1);
        }
    }

    update(deltaTime) {
        // Update non-player entities (players are updated in game engine with input)
        for (const entity of this.entities) {
            if (entity.update && entity.type !== 'player') {
                entity.update(deltaTime);
            }
        }

        // Handle collisions
        this.handleCollisions();

        // Update button states
        this.updateButtons();

        // Update platform targets based on buttons and levers
        this.updatePlatformTargets();

        // Update platform carried entities
        this.updatePlatformCarriedEntities();
    }

    handleCollisions() {
        const players = this.entities.filter(e => e.type === 'player');
        const blocks = this.entities.filter(e => e.type === 'block');
        const walls = this.entities.filter(e => e.type === 'wall');
        const platforms = this.entities.filter(e => e.type === 'platform');

        // Handle block pushing by players BEFORE collision resolution
        for (const player of players) {
            for (const block of blocks) {
                this.handleBlockPushing(player, block);
            }
        }

        // Handle collisions for players (they collide with walls, platforms, AND blocks)
        const solidEntities = [...walls, ...platforms, ...blocks];
        for (const player of players) {
            this.resolveCollisions(player, solidEntities);
        }

        // Handle collisions for blocks (they collide with walls and platforms, but not other blocks)
        for (const block of blocks) {
            this.resolveCollisions(block, [...walls, ...platforms]);
        }
    }

    resolveCollisions(entity, solidEntities) {
        entity.onGround = false;

        for (const solid of solidEntities) {
            if (entity.intersects(solid)) {
                const overlap = this.getOverlap(entity, solid);
                
                // Resolve collision based on smallest overlap
                if (overlap.x < overlap.y) {
                    // Horizontal collision
                    if (entity.x < solid.x) {
                        entity.x = solid.x - entity.width;
                    } else {
                        entity.x = solid.x + solid.width;
                    }
                    entity.velocityX = 0;
                } else {
                    // Vertical collision
                    if (entity.y < solid.y) {
                        // Entity is above solid - landing on top
                        entity.y = solid.y - entity.height;
                        entity.velocityY = 0;
                        
                        // Only set onGround if entity is actually on top of the platform
                        // Check if entity's bottom center is within the platform's horizontal bounds
                        const entityCenterX = entity.x + entity.width / 2;
                        const solidLeft = solid.x;
                        const solidRight = solid.x + solid.width;
                        
                        if (entityCenterX >= solidLeft && entityCenterX <= solidRight) {
                            entity.onGround = true;
                        }
                    } else {
                        // Entity is below solid - hitting from underneath
                        entity.y = solid.y + solid.height;
                        entity.velocityY = 0;
                    }
                }
            }
        }
    }

    getOverlap(a, b) {
        const boundsA = a.getBounds();
        const boundsB = b.getBounds();
        
        const overlapX = Math.min(boundsA.right - boundsB.left, boundsB.right - boundsA.left);
        const overlapY = Math.min(boundsA.bottom - boundsB.top, boundsB.bottom - boundsA.top);
        
        return { x: overlapX, y: overlapY };
    }

    handleBlockPushing(player, block) {
        // Only push if player is moving horizontally
        if (Math.abs(player.velocityX) < 10) return;
        
        const playerBounds = player.getBounds();
        const blockBounds = block.getBounds();
        
        // Check if player and block are at similar vertical levels (can push)
        const verticalOverlap = Math.min(playerBounds.bottom, blockBounds.bottom) - Math.max(playerBounds.top, blockBounds.top);
        if (verticalOverlap < 15) return; // Not enough vertical overlap to push
        
        // Very tight push distance - only when actually touching
        const pushDistance = 2; // Player must be very close/touching to push
        
        if (player.velocityX > 0) {
            // Player moving right - check if player is directly touching the left side of block
            if (playerBounds.right >= blockBounds.left - pushDistance && 
                playerBounds.right <= blockBounds.left + pushDistance) {
                // Set block velocity to match player speed for continuous pushing
                block.velocityX = Math.max(block.velocityX, player.speed * 0.9);
            }
        } else if (player.velocityX < 0) {
            // Player moving left - check if player is directly touching the right side of block
            if (playerBounds.left <= blockBounds.right + pushDistance && 
                playerBounds.left >= blockBounds.right - pushDistance) {
                // Set block velocity to match player speed for continuous pushing
                block.velocityX = Math.min(block.velocityX, -player.speed * 0.9);
            }
        }
    }

    updateButtons() {
        const buttons = this.entities.filter(e => e.type === 'button');
        const checkEntities = this.entities.filter(e => e.type === 'player' || e.type === 'block');
        
        for (const button of buttons) {
            button.checkPressed(checkEntities);
        }
    }

    updatePlatformTargets() {
        const buttons = this.entities.filter(e => e.type === 'button');
        const levers = this.entities.filter(e => e.type === 'lever');
        const platforms = this.entities.filter(e => e.type === 'platform');

        // Update platforms based on buttons - check if ANY linked button is pressed
        for (const platform of platforms) {
            // Check if any button linked to this platform is pressed
            const linkedButtons = buttons.filter(button => 
                button.linkedPlatforms.includes(platform.id)
            );
            const anyButtonPressed = linkedButtons.some(button => button.pressed);
            
            // Check if any lever linked to this platform is active
            const linkedLevers = levers.filter(lever => 
                lever.linkedPlatforms.includes(platform.id)
            );
            const anyLeverActive = linkedLevers.some(lever => lever.state);
            
            // Platform moves to position B if ANY button is pressed OR ANY lever is active
            platform.setTarget(anyButtonPressed || anyLeverActive);
        }
    }

    updatePlatformCarriedEntities() {
        const platforms = this.entities.filter(e => e.type === 'platform');
        const carriableEntities = this.entities.filter(e => e.type === 'player' || e.type === 'block');

        for (const platform of platforms) {
            platform.carriedEntities = [];
            
            for (const entity of carriableEntities) {
                // Check if entity is standing on platform
                if (this.isEntityOnPlatform(entity, platform)) {
                    platform.carriedEntities.push(entity);
                }
            }
        }
    }

    isEntityOnPlatform(entity, platform) {
        const entityBounds = entity.getBounds();
        const platformBounds = platform.getBounds();
        
        // Check if entity is on top of platform
        return (
            entityBounds.bottom <= platformBounds.top + 5 &&
            entityBounds.bottom >= platformBounds.top - 5 &&
            entityBounds.right > platformBounds.left &&
            entityBounds.left < platformBounds.right &&
            entity.velocityY >= 0
        );
    }

    checkLavaCollisions() {
        const players = this.entities.filter(e => e.type === 'player');
        const lavaAreas = this.entities.filter(e => e.type === 'lava');

        for (const player of players) {
            for (const lava of lavaAreas) {
                if (player.intersects(lava)) {
                    return true; // Level failed
                }
            }
        }
        return false;
    }

    checkWinCondition() {
        const players = this.entities.filter(e => e.type === 'player');
        const goalAreas = this.entities.filter(e => e.type === 'goal');

        if (players.length !== 2 || goalAreas.length === 0) {
            return false;
        }

        // Check if both players are in any goal area
        for (const goal of goalAreas) {
            const playersInGoal = players.filter(player => goal.containsPlayer(player));
            if (playersInGoal.length === 2) {
                return true;
            }
        }
        return false;
    }

    handleLeverInteraction(playerId) {
        const player = this.entities.find(e => e.type === 'player' && e.playerNumber === playerId);
        const levers = this.entities.filter(e => e.type === 'lever');

        if (!player) return false;

        for (const lever of levers) {
            const distance = Math.sqrt(
                Math.pow(player.x + player.width/2 - (lever.x + lever.width/2), 2) +
                Math.pow(player.y + player.height/2 - (lever.y + lever.height/2), 2)
            );

            if (distance < 50) { // Interaction range
                lever.toggle();
                return true;
            }
        }
        return false;
    }

    handleButtonInteraction(playerId) {
        const player = this.entities.find(e => e.type === 'player' && e.playerNumber === playerId);
        const buttons = this.entities.filter(e => e.type === 'button');

        if (!player) return false;

        for (const button of buttons) {
            const distance = Math.sqrt(
                Math.pow(player.x + player.width/2 - (button.x + button.width/2), 2) +
                Math.pow(player.y + player.height/2 - (button.y + button.height/2), 2)
            );

            if (distance < 50) { // Interaction range
                // Toggle button pressed state manually
                button.pressed = !button.pressed;
                return true;
            }
        }
        return false;
    }

    getGameState() {
        return {
            entities: this.entities.map(entity => ({
                id: entity.id,
                type: entity.type,
                x: entity.x,
                y: entity.y,
                width: entity.width,
                height: entity.height,
                playerNumber: entity.playerNumber,
                direction: entity.direction, // Pass through direction for sprites
                pressed: entity.pressed,
                state: entity.state,
                velocityX: entity.velocityX,
                velocityY: entity.velocityY,
                comment: entity.comment, // Pass through comment from JSON
                tag: entity.tag, // Pass through any tags
                designer_note: entity.designer_note // Pass through designer notes
            }))
        };
    }
}

module.exports = PhysicsEngine;

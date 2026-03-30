// Game engine for Turtle Reunion

const PhysicsEngine = require('./physics');
const { Player, Wall, Lava, Block, Button, Lever, Platform, GoalArea } = require('./entities');

class GameEngine {
    constructor() {
        this.physics = new PhysicsEngine();
        this.gameState = 'waiting'; // waiting, playing, won, failed
        this.lastUpdateTime = Date.now();
        this.targetFPS = 60;
        this.deltaTime = 1 / this.targetFPS;
        this.playerInputs = {
            1: { left: false, right: false, jump: false },
            2: { left: false, right: false, jump: false }
        };
        this.levelData = null;
        this.gameLoop = null;
    }

    loadLevel(levelData) {
        this.levelData = levelData;
        this.physics.entities = [];
        this.gameState = 'playing';

        // Create entities from level data
        for (const entityData of levelData.entities) {
            let entity;
            
            switch (entityData.type) {
                case 'player':
                    entity = new Player(entityData.x, entityData.y, entityData.playerNumber);
                    break;
                case 'wall':
                    entity = new Wall(entityData.x, entityData.y, entityData.width, entityData.height);
                    break;
                case 'lava':
                    entity = new Lava(entityData.x, entityData.y, entityData.width, entityData.height);
                    break;
                case 'block':
                    entity = new Block(entityData.x, entityData.y, entityData.width, entityData.height);
                    break;
                case 'button':
                    entity = new Button(entityData.x, entityData.y, entityData.width, entityData.height);
                    entity.linkedPlatforms = entityData.linkedPlatforms || [];
                    break;
                case 'lever':
                    entity = new Lever(entityData.x, entityData.y, entityData.width, entityData.height);
                    entity.linkedPlatforms = entityData.linkedPlatforms || [];
                    break;
                case 'platform':
                    entity = new Platform(
                        entityData.x, 
                        entityData.y, 
                        entityData.width, 
                        entityData.height,
                        entityData.positionA,
                        entityData.positionB
                    );
                    // Store the ID for linking
                    if (entityData.id) {
                        entity.id = entityData.id;
                    }
                    break;
                case 'goal':
                    entity = new GoalArea(entityData.x, entityData.y, entityData.width, entityData.height);
                    break;
            }

            if (entity) {
                // Preserve any custom properties from JSON (comments, tags, etc.)
                Object.keys(entityData).forEach(key => {
                    if (!entity.hasOwnProperty(key)) {
                        entity[key] = entityData[key];
                    }
                });
                this.physics.addEntity(entity);
            }
        }
    }

    start() {
        if (this.gameLoop) {
            clearInterval(this.gameLoop);
        }

        this.lastUpdateTime = Date.now();
        this.gameLoop = setInterval(() => {
            this.update();
        }, 1000 / this.targetFPS);
    }

    stop() {
        if (this.gameLoop) {
            clearInterval(this.gameLoop);
            this.gameLoop = null;
        }
    }

    update() {
        if (this.gameState !== 'playing') {
            return;
        }

        const currentTime = Date.now();
        const deltaTime = (currentTime - this.lastUpdateTime) / 1000;
        this.lastUpdateTime = currentTime;

        // Update player entities with input
        const players = this.physics.entities.filter(e => e.type === 'player');
        for (const player of players) {
            const input = this.playerInputs[player.playerNumber] || { left: false, right: false, jump: false };
            player.update(deltaTime, input);
        }

        // Update physics
        this.physics.update(deltaTime);

        // Check for lava collisions (failure condition)
        if (this.physics.checkLavaCollisions()) {
            this.gameState = 'failed';
            this.stop();
            return;
        }

        // Check win condition
        if (this.physics.checkWinCondition()) {
            this.gameState = 'won';
            this.stop();
            return;
        }
    }

    handleInput(playerId, inputType, pressed) {
        if (this.gameState !== 'playing') {
            return;
        }

        if (this.playerInputs[playerId]) {
            if (inputType === 'interact' && pressed) {
                // Handle both lever and button interactions
                const leverResult = this.physics.handleLeverInteraction(playerId);
                if (!leverResult) {
                    this.physics.handleButtonInteraction(playerId);
                }
            } else {
                this.playerInputs[playerId][inputType] = pressed;
            }
        }
    }

    restartLevel() {
        if (this.levelData) {
            this.loadLevel(this.levelData);
            this.start();
        }
    }

    getGameState() {
        const physicsState = this.physics.getGameState();
        return {
            ...physicsState,
            gameState: this.gameState,
            levelComplete: this.gameState === 'won',
            levelFailed: this.gameState === 'failed'
        };
    }

    setPlayerInput(playerId, input) {
        if (this.playerInputs[playerId]) {
            this.playerInputs[playerId] = { ...this.playerInputs[playerId], ...input };
        }
    }
}

module.exports = GameEngine;

// Main server for Turtle Reunion

const express = require('express');
const path = require('path');
const fs = require('fs');
const GameEngine = require('./gameEngine');

const app = express();
const PORT = 3030;

// Game instance
const game = new GameEngine();

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// Serve the main game page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/index.html'));
});

// API Routes

// Get current game state
app.get('/api/gamestate', (req, res) => {
    res.json(game.getGameState());
});

// Handle player input
app.post('/api/input', (req, res) => {
    const { playerId, inputType, pressed } = req.body;
    
    if (!playerId || !inputType || pressed === undefined) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    game.handleInput(playerId, inputType, pressed);
    res.json({ success: true });
});

// Set player input state (for continuous input like movement)
app.post('/api/setinput', (req, res) => {
    const { playerId, input } = req.body;
    
    if (!playerId || !input) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    game.setPlayerInput(playerId, input);
    res.json({ success: true });
});

// Load a level
app.post('/api/loadlevel', (req, res) => {
    const { levelName } = req.body;
    
    if (!levelName) {
        return res.status(400).json({ error: 'Level name required' });
    }

    try {
        const levelPath = path.join(__dirname, '../levels', `${levelName}.json`);
        console.log(`Loading level: ${levelName} from ${levelPath}`);
        
        // Clear require cache to ensure fresh level data
        delete require.cache[require.resolve(levelPath)];
        
        const levelData = JSON.parse(fs.readFileSync(levelPath, 'utf8'));
        console.log(`Level loaded: ${levelData.name} with ${levelData.entities.length} entities`);
        
        game.loadLevel(levelData);
        game.start();
        
        res.json({ success: true, message: 'Level loaded successfully' });
    } catch (error) {
        console.error('Error loading level:', error);
        res.status(500).json({ error: 'Failed to load level' });
    }
});

// Restart current level
app.post('/api/restart', (req, res) => {
    game.restartLevel();
    res.json({ success: true, message: 'Level restarted' });
});

// Get available levels
app.get('/api/levels', (req, res) => {
    try {
        const levelsDir = path.join(__dirname, '../levels');
        const files = fs.readdirSync(levelsDir);
        const levels = files
            .filter(file => file.endsWith('.json'))
            .map(file => file.replace('.json', ''));
        
        res.json({ levels });
    } catch (error) {
        console.error('Error reading levels directory:', error);
        res.json({ levels: [] });
    }
});

// Handle interaction (levers and buttons)
app.post('/api/interact', (req, res) => {
    const { playerId } = req.body;
    
    if (!playerId) {
        return res.status(400).json({ error: 'Player ID required' });
    }

    game.handleInput(playerId, 'interact', true);
    res.json({ success: true });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

// Start server
app.listen(PORT, () => {
    console.log(`Turtle Reunion server running on http://localhost:${PORT}`);
    console.log('Game is ready to play!');
    
    // Load default level if available
    try {
        const defaultLevelPath = path.join(__dirname, '../levels/level1.json');
        if (fs.existsSync(defaultLevelPath)) {
            const levelData = JSON.parse(fs.readFileSync(defaultLevelPath, 'utf8'));
            game.loadLevel(levelData);
            game.start();
            console.log('Default level loaded');
        }
    } catch (error) {
        console.log('No default level found, waiting for level selection');
    }
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    game.stop();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\nShutting down server...');
    game.stop();
    process.exit(0);
});

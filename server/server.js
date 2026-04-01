// Main server for Turtle Reunion

const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const GameEngine = require('./gameEngine');

const app = express();
const PORT = 3030;

// Session registry: sessionId → { engine, lastActivity, slots }
// slots: { 1: timestamp|null, 2: timestamp|null } — null means unoccupied
const sessions = new Map();

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// ---------------------------------------------------------------------------
// Session helpers
// ---------------------------------------------------------------------------

function getSession(sessionId) {
    return sessions.get(sessionId) || null;
}

// A slot is free if it was never claimed, or if its player has been silent >60s
function isSlotFree(session, playerId) {
    const lastSeen = session.slots[playerId];
    if (lastSeen === null) return true;
    return (Date.now() - lastSeen) > 60_000;
}

function getOrCreateSession(sessionId) {
    if (sessions.has(sessionId)) {
        sessions.get(sessionId).lastActivity = Date.now();
        return sessions.get(sessionId);
    }
    const engine = new GameEngine();
    const session = { engine, lastActivity: Date.now(), slots: { 1: null, 2: null } };
    sessions.set(sessionId, session);
    console.log(`New session created: ${sessionId} (total: ${sessions.size})`);
    return session;
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// Serve the main game page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/index.html'));
});

// Join or create a session using a client-supplied passphrase hash.
// The client sends SHA-256(passphrase) as passphraseHash; the server
// applies one more SHA-256 round to derive the sessionId so that
// capturing the network call does not reveal the sessionId.
// No slot is claimed here — the client picks a player on the next screen
// and then calls /api/claim.
app.post('/api/join', (req, res) => {
    const { passphraseHash } = req.body;

    if (!passphraseHash || typeof passphraseHash !== 'string' || passphraseHash.trim().length < 8) {
        return res.status(400).json({ error: 'Invalid passphrase hash' });
    }

    // Derive session ID: SHA-256 of the client hash (second round)
    const sessionId = crypto.createHash('sha256')
        .update(passphraseHash.trim())
        .digest('hex')
        .slice(0, 16);

    const session = getOrCreateSession(sessionId);

    res.json({
        sessionId,
        slots: { 1: !isSlotFree(session, 1), 2: !isSlotFree(session, 2) },
    });
});

// Claim a player slot within an existing session.
// Returns 409 if the slot is already occupied by an active player.
app.post('/api/claim', (req, res) => {
    const { sessionId, playerId } = req.body;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (playerId !== 1 && playerId !== 2) {
        return res.status(400).json({ error: 'playerId must be 1 or 2' });
    }
    if (!isSlotFree(session, playerId)) {
        return res.status(409).json({ error: `Player ${playerId} slot is already taken` });
    }

    session.slots[playerId] = Date.now();
    session.lastActivity    = Date.now();
    res.json({ success: true });
});

// Lightweight status poll used by SessionScene and WaitingScene.
// Returns slot occupancy + current game state without the full entity list.
app.get('/api/session/status', (req, res) => {
    const { sessionId, playerId } = req.query;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    // Refresh slot keepalive if the caller has a claimed slot
    const pid = parseInt(playerId, 10);
    if (pid === 1 || pid === 2) {
        session.slots[pid]   = Date.now();
        session.lastActivity = Date.now();
    }

    const state = session.engine.getGameState();
    res.json({
        slots:     { 1: !isSlotFree(session, 1), 2: !isSlotFree(session, 2) },
        gameState: state.gameState,
    });
});

// Get current game state
app.get('/api/gamestate', (req, res) => {
    const { sessionId, playerId } = req.query;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    // Refresh the player's slot keepalive so the 60s timeout resets
    const pid = parseInt(playerId, 10);
    if (pid === 1 || pid === 2) {
        session.slots[pid] = Date.now();
    }
    session.lastActivity = Date.now();

    res.json(session.engine.getGameState());
});

// Handle player input (single event)
app.post('/api/input', (req, res) => {
    const { sessionId, playerId, inputType, pressed } = req.body;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    if (!playerId || !inputType || pressed === undefined) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    session.slots[playerId] = Date.now();
    session.lastActivity = Date.now();
    session.engine.handleInput(playerId, inputType, pressed);
    res.json({ success: true });
});

// Set player input state (continuous movement)
app.post('/api/setinput', (req, res) => {
    const { sessionId, playerId, input } = req.body;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    if (!playerId || !input) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    session.slots[playerId] = Date.now();
    session.lastActivity = Date.now();
    session.engine.setPlayerInput(playerId, input);
    res.json({ success: true });
});

// Load a level into a session
app.post('/api/loadlevel', (req, res) => {
    const { sessionId, levelName } = req.body;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    if (!levelName) {
        return res.status(400).json({ error: 'Level name required' });
    }

    try {
        const levelPath = path.join(__dirname, '../levels', `${levelName}.json`);
        console.log(`Session ${sessionId}: loading level ${levelName}`);
        delete require.cache[require.resolve(levelPath)];
        const levelData = JSON.parse(fs.readFileSync(levelPath, 'utf8'));
        console.log(`Level loaded: ${levelData.name} with ${levelData.entities.length} entities`);
        session.engine.loadLevel(levelData);
        session.engine.start();
        session.lastActivity = Date.now();
        res.json({ success: true, message: 'Level loaded successfully' });
    } catch (error) {
        console.error('Error loading level:', error);
        res.status(500).json({ error: 'Failed to load level' });
    }
});

// Restart current level
app.post('/api/restart', (req, res) => {
    const { sessionId } = req.body;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    session.engine.restartLevel();
    session.lastActivity = Date.now();
    res.json({ success: true, message: 'Level restarted' });
});

// Get available levels (global — no session required)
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
    const { sessionId, playerId } = req.body;
    const session = getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    if (!playerId) {
        return res.status(400).json({ error: 'Player ID required' });
    }

    session.slots[playerId] = Date.now();
    session.lastActivity = Date.now();
    session.engine.handleInput(playerId, 'interact', true);
    res.json({ success: true });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

// ---------------------------------------------------------------------------
// Session garbage collection — destroy sessions idle for 30+ minutes
// ---------------------------------------------------------------------------
const SESSION_TTL_MS = 30 * 60 * 1000;
setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
        if (now - session.lastActivity > SESSION_TTL_MS) {
            session.engine.stop();
            sessions.delete(id);
            console.log(`Session ${id} expired and cleaned up (total: ${sessions.size})`);
        }
    }
}, 5 * 60 * 1000);

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
app.listen(PORT, () => {
    console.log(`Turtle Reunion server running on http://localhost:${PORT}`);
    console.log('Waiting for players to create sessions...');
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    for (const session of sessions.values()) session.engine.stop();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\nShutting down server...');
    for (const session of sessions.values()) session.engine.stop();
    process.exit(0);
});

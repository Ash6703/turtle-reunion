# Turtle Reunion

Turtle Reunion is a two-player cooperative puzzle platformer playable in a mobile browser. Two players open the game on their phones and guide their turtles through physics-based puzzles to reunite.

---

## Game Rules

- Both players must reach the goal area **simultaneously** to win
- Either player touching lava = instant level fail and restart
- No checkpoints — each failure resets the level to its initial state
- One player may reach the goal and wait for the other

---

## Controls (Mobile)

Each player controls their own turtle on their own device.

| Control | Location | Action |
|---------|----------|--------|
| D-pad left / right | Bottom-left | Move turtle horizontally |
| D-pad up | Bottom-left | Jump |
| Interact button | Bottom-right | Toggle nearby lever or press button |

---

## Architecture

```
Browser (Player 1) ─── HTTP polling ──┐
                                       ├── Node.js server (game loop @ 60fps)
Browser (Player 2) ─── HTTP polling ──┘
```

- **Server** owns all physics and game state; runs the authoritative 60fps game loop
- **Clients** render the world via HTML5 Canvas and forward input to the server
- **Server** responds to state polls on every animation frame

### Key API Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/gamestate` | Full serialized entity list + game state |
| POST | `/api/setinput` | `{ playerId, input: {left, right, jump} }` |
| POST | `/api/interact` | `{ playerId }` — toggles nearby lever or button |
| POST | `/api/loadlevel` | `{ levelName }` — loads a level JSON by name |
| POST | `/api/restart` | Reloads current level |
| GET | `/api/levels` | Lists available level JSON files |

---

## Level Entities

| Type | Behavior |
|------|----------|
| `player` | Turtle controlled by one player; affected by gravity and collisions |
| `wall` | Static solid obstacle; blocks players and blocks |
| `lava` | Hazard; non-solid; instant level fail on contact |
| `block` | Solid; pushable by either player; interacts with platforms and buttons |
| `button` | Activated while a player or block stands on it; controls linked platforms |
| `lever` | Binary toggle activated by player interact; controls linked platforms |
| `platform` | Moves between two positions (`positionA` ↔ `positionB`); carries standing players |
| `goal` | Non-solid region; level completes when both players are inside simultaneously |

### Platform Behavior

**Button-linked platforms** move toward `positionB` while pressed and return to `positionA` when released. Direction reverses immediately if state changes mid-motion.

**Lever-linked platforms** move to `positionA` or `positionB` depending on lever state. Toggling the lever mid-motion reverses direction.

---

## Level Format

Levels are JSON files in `levels/`. Each file contains a `name`, `description`, and `entities` array.

```json
{
  "name": "Example Level",
  "description": "Push the block onto the button to raise the platform.",
  "entities": [
    { "type": "player", "playerNumber": 1, "x": 100, "y": 500 },
    { "type": "player", "playerNumber": 2, "x": 700, "y": 500 },
    { "type": "wall",   "x": 0,   "y": 560, "width": 800, "height": 40 },
    { "type": "block",  "x": 200, "y": 500, "width": 40,  "height": 40 },
    { "type": "button", "x": 400, "y": 556, "linkedPlatforms": ["platform-1"] },
    { "type": "platform", "id": "platform-1",
      "positionA": { "x": 500, "y": 400 },
      "positionB": { "x": 500, "y": 200 } },
    { "type": "goal",   "x": 650, "y": 480, "width": 80, "height": 80 }
  ]
}
```

Platforms are linked to buttons or levers by matching `id` strings in the `linkedPlatforms` array.

---

## Development Setup

```bash
npm install
npm run dev   # auto-reload on server/levels changes
```

Server runs at `http://localhost:3000`.

To test on a phone, find your machine's local IP and open `http://<your-ip>:3000` in the phone's browser (both devices must be on the same WiFi network):

```zsh
ipconfig getifaddr en0
```

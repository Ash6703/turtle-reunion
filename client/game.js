// Turtle Reunion — Phaser 3 client
// Architecture: BootScene → PassphraseScene → SessionScene → LevelSelectScene → GameScene
//                                                                       ↕
//                                                               WaitingScene (P2)
// Server is untouched; all game logic remains server-authoritative.

// ---------------------------------------------------------------------------
// Passphrase hashing — Web Crypto API (no library needed)
// Computes SHA-256 of the passphrase client-side so the plaintext never
// leaves the browser. The server applies a second SHA-256 round to derive
// the sessionId, so capturing this hash from network traffic is not enough
// to join or observe the session.
// ---------------------------------------------------------------------------
async function hashPassphrase(passphrase) {
  const encoded = new TextEncoder().encode(passphrase.trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24);
}

// ---------------------------------------------------------------------------
// PWA: Service worker registration
// ---------------------------------------------------------------------------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/service-worker.js', { scope: '/' })
      .then(reg => console.log('SW registered, scope:', reg.scope))
      .catch(err => console.warn('SW registration failed:', err));
  });
}

// ---------------------------------------------------------------------------
// BootScene — preload sprites, show loading bar, transition to PassphraseScene
// ---------------------------------------------------------------------------
class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    // Background while loading
    this.add.rectangle(400, 300, 800, 600, 0x2c3e50);

    // Loading bar
    const trackBg = this.add.rectangle(400, 300, 402, 22, 0x34495e);
    const bar = this.add.rectangle(199, 300, 0, 18, 0x3498db).setOrigin(0, 0.5);
    this.load.on('progress', value => {
      bar.width = 400 * value;
    });

    // Loading label
    this.add.text(400, 270, 'Loading...', {
      fontSize: '16px',
      color: '#ecf0f1',
      fontFamily: 'Arial',
    }).setOrigin(0.5);

    // Texture keys follow the pattern player${playerNumber}-${direction}
    // so GameScene can build the key directly from entity data.
    this.load.image('player1-left', 'assets/sprites/player1-left.png');
    this.load.image('player1-right', 'assets/sprites/player1-right.png');
    this.load.image('player2-left', 'assets/sprites/player2-left.png');
    this.load.image('player2-right', 'assets/sprites/player2-right.png');
  }

  create() {
    this.scene.start('PassphraseScene');
  }
}

// ---------------------------------------------------------------------------
// PassphraseScene — title screen + passphrase entry
// ---------------------------------------------------------------------------
class PassphraseScene extends Phaser.Scene {
  constructor() {
    super({ key: 'PassphraseScene' });
    this.passphraseInput = null;
    this.errorText = null;
  }

  create() {
    this.add.rectangle(400, 300, 800, 600, 0x87ceeb);
    this.buildTitle();
    this.buildPassphraseInput();
    this.buildJoinButton();
    this.buildKeyboardHint();
  }

  buildTitle() {
    const turtle = this.add.text(400, 90, '🐢  🐢', {
      fontSize: '44px',
    }).setOrigin(0.5);
    this.tweens.add({
      targets: turtle, y: 74, duration: 700,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });

    const titleContainer = this.add.container(400, 175);
    titleContainer.add([
      this.add.text(-120, 0, 'TURTLE', {
        fontSize: '52px', fontFamily: 'Arial Black, Arial',
        fontStyle: 'bold', color: '#e74c3c',
      }).setOrigin(0.5),
      this.add.text(100, 0, 'REUNION', {
        fontSize: '52px', fontFamily: 'Arial Black, Arial',
        fontStyle: 'bold', color: '#3498db',
      }).setOrigin(0.5),
    ]);

    this.add.text(400, 225, 'Two-player cooperative puzzle platformer', {
      fontSize: '15px', color: '#2c3e50', fontFamily: 'Arial',
    }).setOrigin(0.5);

    this.add.text(400, 275, 'Enter a passphrase to create or join a session.\nBoth players must use the same passphrase.', {
      fontSize: '13px', color: '#34495e', fontFamily: 'Arial',
      align: 'center',
    }).setOrigin(0.5);
  }

  buildPassphraseInput() {
    this.add.text(400, 320, 'Session passphrase', {
      fontSize: '14px', fontFamily: 'Arial',
      fontStyle: 'bold', color: '#2c3e50',
    }).setOrigin(0.5);

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'e.g. "turtles forever"';
    input.autocomplete = 'off';
    input.autocorrect  = 'off';
    input.autocapitalize = 'none';
    input.spellcheck   = false;
    Object.assign(input.style, {
      position: 'fixed', zIndex: '1000',
      fontSize: '18px',  // 16px+ prevents iOS auto-zoom
      fontFamily: 'Arial', padding: '10px 14px',
      border: '2px solid #2c3e50', borderRadius: '6px',
      background: '#ffffff', color: '#2c3e50',
      outline: 'none', boxSizing: 'border-box',
      textAlign: 'center',
    });
    document.body.appendChild(input);
    this.passphraseInput = input;

    // Defer first position to next frame so canvas has been laid out
    requestAnimationFrame(() => this.positionPassphraseInput());
    this.scale.on('resize', this.positionPassphraseInput, this);

    // Enter key submits
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') this.joinSession();
    });

    this.events.on('shutdown', () => {
      this.passphraseInput?.remove();
      this.passphraseInput = null;
      this.scale.off('resize', this.positionPassphraseInput, this);
    });
  }

  positionPassphraseInput() {
    if (!this.passphraseInput) return;
    const rect  = this.game.canvas.getBoundingClientRect();
    const scale = rect.width / 800;
    const lw    = 380; // logical width — wider on dedicated screen
    this.passphraseInput.style.left  = (rect.left + (400 - lw / 2) * scale) + 'px';
    this.passphraseInput.style.top   = (rect.top  + 345 * scale) + 'px';
    this.passphraseInput.style.width = (lw * scale) + 'px';
  }

  buildJoinButton() {
    const btn = this.add.rectangle(400, 430, 240, 58, 0xe74c3c)
      .setStrokeStyle(2, 0xc0392b)
      .setInteractive({ useHandCursor: true });
    this.add.text(400, 430, 'Join Session  ▶', {
      fontSize: '20px', fontFamily: 'Arial',
      fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    btn.on('pointerover', () => btn.setFillStyle(0xc0392b));
    btn.on('pointerout',  () => btn.setFillStyle(0xe74c3c));
    btn.on('pointerdown', () => this.joinSession());
  }

  buildKeyboardHint() {
    this.add.text(400, 565, 'In-game: P1 = Arrow Keys + ↓ interact   |   P2 = WASD + S interact', {
      fontSize: '11px', fontFamily: 'Arial', color: '#2c3e50', alpha: 0.6,
    }).setOrigin(0.5);
  }

  showError(msg) {
    if (!this.errorText) {
      this.errorText = this.add.text(400, 495, '', {
        fontSize: '13px', fontFamily: 'Arial', color: '#e74c3c',
      }).setOrigin(0.5);
    }
    this.errorText.setText(msg);
  }

  async joinSession() {
    const raw = (this.passphraseInput?.value || '').trim();
    if (!raw) { this.showError('Please enter a passphrase.'); return; }
    this.showError('');

    let passphraseHash;
    try {
      passphraseHash = await hashPassphrase(raw);
    } catch {
      this.showError('Could not hash passphrase. Try a different browser.');
      return;
    }

    fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphraseHash }),
    })
      .then(async r => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Join failed');
        return data;
      })
      .then(data => {
        this.registry.set('sessionId', data.sessionId);
        this.registry.set('sessionSlots', data.slots);
        this.scene.start('SessionScene');
      })
      .catch(err => {
        console.warn('Join error:', err);
        this.showError(err.message || 'Could not join. Is the server running?');
      });
  }
}

// ---------------------------------------------------------------------------
// SessionScene — pick Player 1 or Player 2
// ---------------------------------------------------------------------------
class SessionScene extends Phaser.Scene {
  constructor() {
    super({ key: 'SessionScene' });
    this.selectedPlayerId = 1;
    this.playerBtns = [];
    this.errorText = null;
  }

  create() {
    this.add.rectangle(400, 300, 800, 600, 0x87ceeb);

    this.add.text(400, 100, 'Choose your player', {
      fontSize: '28px', fontFamily: 'Arial Black, Arial',
      fontStyle: 'bold', color: '#2c3e50',
    }).setOrigin(0.5);

    this.add.text(400, 145, 'Each player connects from their own device using the same passphrase.', {
      fontSize: '13px', fontFamily: 'Arial', color: '#34495e',
    }).setOrigin(0.5);

    // Read initial slot state passed from PassphraseScene
    const slots = this.registry.get('sessionSlots') || { 1: false, 2: false };
    this.buildPlayerButtons(slots);
    this.buildContinueButton();
    this.buildBackButton();
  }

  buildPlayerButtons(slots) {
    const configs = [
      { id: 1, label: 'Player 1', color: 0x3498db, x: 230, y: 280 },
      { id: 2, label: 'Player 2', color: 0x27ae60, x: 570, y: 280 },
    ];
    this.playerBtns = [];

    for (const cfg of configs) {
      const taken = slots[cfg.id] === true;
      const isActive = cfg.id === this.selectedPlayerId && !taken;
      const fillColor = taken ? 0xbdc3c7 : (isActive ? cfg.color : 0x95a5a6);

      const bg = this.add.rectangle(cfg.x, cfg.y, 230, 130, fillColor)
        .setStrokeStyle(isActive ? 3 : 1, taken ? 0x95a5a6 : 0x2c3e50)
        .setInteractive({ useHandCursor: !taken });

      this.add.text(cfg.x, cfg.y - 22, cfg.label, {
        fontSize: '22px', fontFamily: 'Arial', fontStyle: 'bold',
        color: taken ? '#95a5a6' : '#ffffff',
      }).setOrigin(0.5);

      this.add.text(cfg.x, cfg.y + 18, taken ? '🔒 Taken' : 'Available', {
        fontSize: '14px', fontFamily: 'Arial',
        color: taken ? '#e74c3c' : '#ecf0f1',
      }).setOrigin(0.5);

      if (!taken) {
        bg.on('pointerdown', () => this.selectPlayer(cfg.id));
        bg.on('pointerover', () => { if (this.selectedPlayerId !== cfg.id) bg.setFillStyle(0x7f8c8d); });
        bg.on('pointerout',  () => { if (this.selectedPlayerId !== cfg.id) bg.setFillStyle(0x95a5a6); });
      }

      this.playerBtns.push({ id: cfg.id, bg, color: cfg.color, taken });
    }
  }

  selectPlayer(id) {
    this.selectedPlayerId = id;
    for (const btn of this.playerBtns) {
      if (btn.taken) continue;
      const active = btn.id === id;
      btn.bg.setFillStyle(active ? btn.color : 0x95a5a6);
      btn.bg.setStrokeStyle(active ? 3 : 1, 0x2c3e50);
    }
  }

  buildContinueButton() {
    const btn = this.add.rectangle(400, 430, 220, 55, 0x27ae60)
      .setStrokeStyle(2, 0x219a52)
      .setInteractive({ useHandCursor: true });
    this.add.text(400, 430, 'Continue  ▶', {
      fontSize: '20px', fontFamily: 'Arial', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    btn.on('pointerover', () => btn.setFillStyle(0x219a52));
    btn.on('pointerout',  () => btn.setFillStyle(0x27ae60));
    btn.on('pointerdown', () => this.claimSlot());
  }

  buildBackButton() {
    const btn = this.add.text(30, 570, '← Back', {
      fontSize: '14px', fontFamily: 'Arial', color: '#2c3e50',
      backgroundColor: '#00000022', padding: { x: 8, y: 4 },
    }).setOrigin(0, 1).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.scene.start('PassphraseScene'));
  }

  showError(msg) {
    if (!this.errorText) {
      this.errorText = this.add.text(400, 510, '', {
        fontSize: '13px', fontFamily: 'Arial', color: '#e74c3c',
      }).setOrigin(0.5);
    }
    this.errorText.setText(msg);
  }

  claimSlot() {
    const sessionId = this.registry.get('sessionId');
    const playerId  = this.selectedPlayerId;

    fetch('/api/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, playerId }),
    })
      .then(async r => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Claim failed');
        return data;
      })
      .then(() => {
        this.registry.set('playerId', playerId);
        if (playerId === 1) {
          this.scene.start('LevelSelectScene');
        } else {
          this.scene.start('WaitingScene');
        }
      })
      .catch(err => {
        console.warn('Claim error:', err);
        this.showError(err.message || 'Could not claim slot. Try again.');
      });
  }
}

// ---------------------------------------------------------------------------
// LevelSelectScene — Player 1 picks a level from a grid
// ---------------------------------------------------------------------------
class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LevelSelectScene' });
  }

  create() {
    this.add.rectangle(400, 300, 800, 600, 0x2c3e50);

    this.add.text(400, 50, 'Select a Level', {
      fontSize: '26px', fontFamily: 'Arial Black, Arial',
      fontStyle: 'bold', color: '#ecf0f1',
    }).setOrigin(0.5);

    this.add.text(400, 88, 'Click a level to start — Player 2 will join automatically', {
      fontSize: '13px', fontFamily: 'Arial', color: '#bdc3c7',
    }).setOrigin(0.5);

    const levels = this.registry.get('levels') || [];
    if (levels.length === 0) {
      // Fetch if not already in registry (e.g. page refresh)
      fetch('/api/levels')
        .then(r => r.json())
        .then(data => {
          const sorted = (data.levels || []).sort((a, b) => {
            return (parseInt(a.replace(/\D/g, ''), 10) || 0) -
                   (parseInt(b.replace(/\D/g, ''), 10) || 0);
          });
          this.registry.set('levels', sorted);
          this.buildGrid(sorted);
        });
    } else {
      this.buildGrid(levels);
    }

    this.buildBackButton();
  }

  buildGrid(levels) {
    // 4 columns × 3 rows; box = 165 × 75; col spacing = 185; row spacing = 100
    const BOX_W = 165, BOX_H = 75;
    const COL_SPACING = 185, ROW_SPACING = 100;
    const START_X = 122, START_Y = 185; // center of first box

    levels.forEach((levelName, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const cx  = START_X + col * COL_SPACING;
      const cy  = START_Y + row * ROW_SPACING;

      const display = levelName.replace(/^level/i, 'Level ');

      const box = this.add.rectangle(cx, cy, BOX_W, BOX_H, 0x34495e)
        .setStrokeStyle(2, 0x5d6d7e)
        .setInteractive({ useHandCursor: true });

      this.add.text(cx, cy, display, {
        fontSize: '18px', fontFamily: 'Arial', fontStyle: 'bold', color: '#ecf0f1',
      }).setOrigin(0.5);

      box.on('pointerover', () => box.setFillStyle(0x3498db));
      box.on('pointerout',  () => box.setFillStyle(0x34495e));
      box.on('pointerdown', () => this.loadLevel(levelName));
    });
  }

  loadLevel(levelName) {
    const sessionId = this.registry.get('sessionId');
    this.registry.set('currentLevel', levelName);

    fetch('/api/loadlevel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, levelName }),
    })
      .then(() => this.scene.start('GameScene'))
      .catch(err => console.warn('loadlevel error:', err));
  }

  buildBackButton() {
    const btn = this.add.text(30, 570, '← Back', {
      fontSize: '14px', fontFamily: 'Arial', color: '#bdc3c7',
      backgroundColor: '#00000033', padding: { x: 8, y: 4 },
    }).setOrigin(0, 1).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.scene.start('SessionScene'));
  }
}

// ---------------------------------------------------------------------------
// WaitingScene — Player 2 waits for Player 1 to select a level
// ---------------------------------------------------------------------------
class WaitingScene extends Phaser.Scene {
  constructor() {
    super({ key: 'WaitingScene' });
    this.pollEvent = null;
    this.statusText = null;
  }

  create() {
    this.add.rectangle(400, 300, 800, 600, 0x87ceeb);

    this.add.text(400, 200, '🐢', { fontSize: '60px' }).setOrigin(0.5);
    this.add.text(400, 270, 'You are Player 2', {
      fontSize: '22px', fontFamily: 'Arial', fontStyle: 'bold', color: '#27ae60',
    }).setOrigin(0.5);

    this.statusText = this.add.text(400, 330, 'Checking session...', {
      fontSize: '16px', fontFamily: 'Arial', color: '#2c3e50', align: 'center',
    }).setOrigin(0.5);

    this.add.text(400, 390, 'The game will start automatically\nwhen Player 1 selects a level.', {
      fontSize: '13px', fontFamily: 'Arial', color: '#7f8c8d', align: 'center',
    }).setOrigin(0.5);

    this.buildBackButton();

    // Start polling every 2 seconds
    this.pollEvent = this.time.addEvent({
      delay: 2000,
      loop: true,
      callback: this.pollStatus,
      callbackScope: this,
    });
    // Also poll immediately on create
    this.pollStatus();
  }

  pollStatus() {
    const sessionId = this.registry.get('sessionId');
    const playerId  = this.registry.get('playerId') || 2;

    fetch(`/api/session/status?sessionId=${sessionId}&playerId=${playerId}`)
      .then(r => r.json())
      .then(data => {
        if (data.error) { this.statusText?.setText('Session error — go back and rejoin.'); return; }

        if (data.gameState !== 'waiting') {
          // Game has started — Player 1 picked a level
          if (this.pollEvent) { this.pollEvent.remove(); this.pollEvent = null; }
          this.scene.start('GameScene');
          return;
        }

        if (!data.slots[1]) {
          this.statusText?.setText('Waiting for Player 1 to join...');
        } else {
          this.statusText?.setText('Waiting for Player 1 to select a level...');
        }
      })
      .catch(() => {
        this.statusText?.setText('Could not reach server — retrying...');
      });
  }

  buildBackButton() {
    const btn = this.add.text(30, 570, '← Back', {
      fontSize: '14px', fontFamily: 'Arial', color: '#2c3e50',
      backgroundColor: '#00000022', padding: { x: 8, y: 4 },
    }).setOrigin(0, 1).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => {
      if (this.pollEvent) { this.pollEvent.remove(); this.pollEvent = null; }
      this.scene.start('PassphraseScene');
    });
  }

  shutdown() {
    if (this.pollEvent) { this.pollEvent.remove(); this.pollEvent = null; }
  }
}

// ---------------------------------------------------------------------------
// GameScene — main gameplay: polling, entity rendering, input, overlays
// ---------------------------------------------------------------------------
class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });

    // HTTP polling state
    this.fetchInFlight = false;
    this.lastGameState = null;

    // Entity map: entityId → { go, type, lastDirection, lastPressed, lastState }
    this.entityMap = new Map();

    // Input state
    this.lastSentInput = { left: false, right: false, jump: false };
    this.touchState = { left: false, right: false, jump: false };

    // Scene state
    this.sessionId = null;
    this.playerId = 1;
    this.currentLevel = 'level1';
    this.availableLevels = [];
    this.overlayGroup = null;

    // Debug comment overlay
    this.commentMode = false;
    this.commentObjects = [];
  }

  create() {
    // Read shared state from registry
    this.sessionId = this.registry.get('sessionId') || '';
    this.playerId = this.registry.get('playerId') || 1;
    this.currentLevel = this.registry.get('currentLevel') || 'level1';
    this.availableLevels = this.registry.get('levels') || [];

    // Sky-blue background fills the whole canvas
    this.add.rectangle(400, 300, 800, 600, 0x87ceeb);

    // Keyboard input
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D');

    // One-shot interact keys (fire on keydown, not held)
    const downKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
    const sKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    downKey.on('down', () => { if (this.playerId === 1) this.sendInteract(); });
    sKey.on('down', () => { if (this.playerId === 2) this.sendInteract(); });

    // Debug comment overlay toggle
    const cKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    cKey.on('down', () => {
      this.commentMode = !this.commentMode;
      this.rebuildCommentOverlay();
    });

    // Back to lobby (Escape)
    const escKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    escKey.on('down', () => this.backToLobby());

    // Overlay group for win/fail screens
    this.overlayGroup = this.add.group();

    // Touch D-pad
    this.createTouchControls();

    // Player indicator
    this.add.text(8, 8, `You are Player ${this.playerId}`, {
      fontSize: '13px',
      fontFamily: 'Arial',
      color: this.playerId === 1 ? '#3498db' : '#27ae60',
      backgroundColor: '#00000066',
      padding: { x: 4, y: 2 },
    }).setDepth(90);
  }

  // -------------------------------------------------------------------------
  // Touch D-pad
  // -------------------------------------------------------------------------
  createTouchControls() {
    const alpha = 0.45;
    const r     = 36;
    const depth = 100;

    // Lobby button is always present regardless of device
    const lobbyBtn = this.add.text(792, 8, '⬅ Lobby', {
      fontSize: '13px',
      fontFamily: 'Arial',
      color: '#ecf0f1',
      backgroundColor: '#00000066',
      padding: { x: 4, y: 2 },
    }).setOrigin(1, 0).setDepth(depth).setInteractive({ useHandCursor: true });
    lobbyBtn.on('pointerdown', () => this.backToLobby());

    // Desktop: keyboard only — skip all on-screen controls
    if (!this.sys.game.device.input.touch) return;

    // Mobile controls
    const makeBtn = (x, y, label, color, onDown, onUp) => {
      const circle = this.add.circle(x, y, r, color, alpha)
        .setDepth(depth)
        .setInteractive();
      this.add.text(x, y, label, {
        fontSize: '22px',
        fontFamily: 'Arial',
        color: '#ffffff',
      }).setOrigin(0.5).setDepth(depth + 1);

      circle.on('pointerdown', () => { circle.setAlpha(0.85); onDown(); });
      circle.on('pointerup',   () => { circle.setAlpha(alpha); onUp();  });
      circle.on('pointerout',  () => { circle.setAlpha(alpha); onUp();  });
      return circle;
    };

    // Bottom-left: movement (left / right)
    makeBtn(55,  555, '◀', 0x2c3e50,
      () => { this.touchState.left  = true;  },
      () => { this.touchState.left  = false; }
    );
    makeBtn(150, 555, '▶', 0x2c3e50,
      () => { this.touchState.right = true;  },
      () => { this.touchState.right = false; }
    );

    // Bottom-right: jump (slightly higher) + interact (bottom corner)
    makeBtn(715, 490, '▲', 0x2c3e50,
      () => { this.touchState.jump  = true;  },
      () => { this.touchState.jump  = false; }
    );

    const actBtn = this.add.circle(770, 555, r, 0xe74c3c, alpha)
      .setDepth(depth)
      .setInteractive();
    this.add.text(770, 555, 'ACT', {
      fontSize: '14px',
      fontFamily: 'Arial',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(depth + 1);
    actBtn.on('pointerdown', () => { actBtn.setAlpha(0.85); this.sendInteract(); });
    actBtn.on('pointerup',   () => actBtn.setAlpha(alpha));
    actBtn.on('pointerout',  () => actBtn.setAlpha(alpha));
  }

  // -------------------------------------------------------------------------
  // Game loop
  // -------------------------------------------------------------------------
  update() {
    this.processInput();
    this.pollGameState();
  }

  processInput() {
    const myInput = {
      left: (this.cursors.left.isDown && this.playerId === 1)
         || (this.wasd.A.isDown && this.playerId === 2)
         || this.touchState.left,
      right: (this.cursors.right.isDown && this.playerId === 1)
          || (this.wasd.D.isDown && this.playerId === 2)
          || this.touchState.right,
      jump: (this.cursors.up.isDown && this.playerId === 1)
         || (this.wasd.W.isDown && this.playerId === 2)
         || this.touchState.jump,
    };

    // Only POST when input state changes to reduce HTTP traffic
    if (JSON.stringify(myInput) !== JSON.stringify(this.lastSentInput)) {
      this.lastSentInput = { ...myInput };
      this.sendInput(myInput);
    }
  }

  pollGameState() {
    if (this.fetchInFlight) return;
    this.fetchInFlight = true;

    fetch(`/api/gamestate?sessionId=${this.sessionId}&playerId=${this.playerId}`)
      .then(r => r.json())
      .then(data => {
        this.fetchInFlight = false;
        if (data.error) { console.warn('gamestate error:', data.error); return; }
        this.applyGameState(data);
      })
      .catch(() => {
        this.fetchInFlight = false;
      });
  }

  // -------------------------------------------------------------------------
  // Game state application + entity diffing
  // -------------------------------------------------------------------------
  applyGameState(data) {
    const { gameState, entities } = data;

    // Build set of IDs in this response
    const incomingIds = new Set(entities.map(e => e.id));

    // Destroy entities that no longer exist (level transition, etc.)
    for (const [id, entry] of this.entityMap) {
      if (!incomingIds.has(id)) {
        entry.go.destroy();
        this.entityMap.delete(id);
      }
    }

    // Create or update each entity
    for (const entity of entities) {
      if (this.entityMap.has(entity.id)) {
        this.updateEntityObject(entity, this.entityMap.get(entity.id));
      } else {
        const entry = this.createEntityObject(entity);
        if (entry) this.entityMap.set(entity.id, entry);
      }
    }

    // Rebuild comment overlay if active (positions change each frame)
    if (this.commentMode) this.rebuildCommentOverlay();

    // Handle game state transitions (overlay, screen shake) only on change
    const prevState = this.lastGameState?.gameState;
    if (gameState !== prevState) {
      this.handleStateTransition(gameState);
    }

    this.lastGameState = data;
  }

  createEntityObject(entity) {
    const { x, y, width, height, type } = entity;
    // Center origin: Phaser Rectangle/Image defaults to center anchor
    const cx = x + width / 2;
    const cy = y + height / 2;
    let go;

    switch (type) {
      case 'player': {
        const key = `player${entity.playerNumber}-${entity.direction}`;
        go = this.add.image(cx, cy, key).setDisplaySize(width, height);
        return { go, type, lastDirection: entity.direction };
      }

      case 'wall':
        go = this.add.rectangle(cx, cy, width, height, 0x34495e)
          .setStrokeStyle(1, 0x2c3e50);
        return { go, type };

      case 'lava': {
        go = this.add.rectangle(cx, cy, width, height, 0xe74c3c);
        // Subtle shimmer: alpha oscillates
        this.tweens.add({
          targets: go,
          alpha: { from: 1.0, to: 0.75 },
          duration: 500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        return { go, type };
      }

      case 'block':
        go = this.add.rectangle(cx, cy, width, height, 0x8e44ad)
          .setStrokeStyle(2, 0x663399);
        return { go, type };

      case 'button':
        go = this.add.rectangle(cx, cy, width, height,
          entity.pressed ? 0xf39c12 : 0x95a5a6)
          .setStrokeStyle(1, 0x2c3e50);
        return { go, type, lastPressed: entity.pressed };

      case 'lever': {
        // Container holds: base rect [0], handle rect [1], label text [2]
        const base = this.add.rectangle(0, height / 2 - 5, width, 10, 0x7f8c8d);
        const handle = this.add.rectangle(0, -(height / 4), width / 2, height - 12,
          entity.state ? 0x27ae60 : 0xe74c3c);
        const label = this.add.text(0, 0, entity.state ? 'B' : 'A', {
          fontSize: '11px',
          fontFamily: 'Arial',
          fontStyle: 'bold',
          color: '#ffffff',
        }).setOrigin(0.5);
        go = this.add.container(cx, cy, [base, handle, label]);
        return { go, type, lastState: entity.state };
      }

      case 'platform':
        go = this.add.rectangle(cx, cy, width, height, 0x16a085)
          .setStrokeStyle(2, 0x138d75);
        return { go, type };

      case 'goal': {
        go = this.add.rectangle(cx, cy, width, height, 0xf1c40f, 0.35)
          .setStrokeStyle(3, 0xf1c40f);
        // Pulsing effect
        this.tweens.add({
          targets: go,
          scaleX: 1.06,
          scaleY: 1.06,
          alpha: 0.6,
          duration: 900,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        // "GOAL" label
        this.add.text(cx, cy, 'GOAL', {
          fontSize: '14px',
          fontFamily: 'Arial',
          fontStyle: 'bold',
          color: '#f39c12',
        }).setOrigin(0.5).setDepth(1);
        return { go, type };
      }

      default:
        console.warn('Unknown entity type:', type);
        return null;
    }
  }

  updateEntityObject(entity, entry) {
    const { go, type } = entry;
    const { x, y, width, height } = entity;
    const cx = x + width / 2;
    const cy = y + height / 2;

    go.setPosition(cx, cy);

    switch (type) {
      case 'player': {
        const key = `player${entity.playerNumber}-${entity.direction}`;
        if (entry.lastDirection !== entity.direction) {
          go.setTexture(key);
          entry.lastDirection = entity.direction;
        }
        break;
      }
      case 'button': {
        if (entry.lastPressed !== entity.pressed) {
          go.setFillStyle(entity.pressed ? 0xf39c12 : 0x95a5a6);
          entry.lastPressed = entity.pressed;
        }
        break;
      }
      case 'lever': {
        if (entry.lastState !== entity.state) {
          // go.list[1] = handle rect, go.list[2] = label text
          go.list[1].setFillStyle(entity.state ? 0x27ae60 : 0xe74c3c);
          go.list[2].setText(entity.state ? 'B' : 'A');
          entry.lastState = entity.state;
        }
        break;
      }
      // wall, lava, block, platform, goal: position update above is sufficient
    }
  }

  // -------------------------------------------------------------------------
  // Win / Fail overlays and screen shake
  // -------------------------------------------------------------------------
  handleStateTransition(newState) {
    this.clearOverlay();

    if (newState === 'won') {
      this.showWinOverlay();
    } else if (newState === 'failed') {
      this.showFailOverlay();
      this.cameras.main.shake(300, 0.015);
    }
  }

  showWinOverlay() {
    const bg = this.add.rectangle(400, 300, 800, 600, 0x000000, 0).setDepth(50);
    this.tweens.add({ targets: bg, alpha: 0.55, duration: 400 });

    const title = this.add.text(400, 210, '🎉 LEVEL COMPLETE! 🎉', {
      fontSize: '32px',
      fontFamily: 'Arial Black, Arial',
      fontStyle: 'bold',
      color: '#f1c40f',
    }).setOrigin(0.5).setDepth(51).setAlpha(0);
    this.tweens.add({ targets: title, alpha: 1, y: 195, duration: 500, ease: 'Back.Out' });

    const levels = this.registry.get('levels') || [];
    const idx = levels.indexOf(this.currentLevel);
    const hasNext = idx !== -1 && idx < levels.length - 1;
    const btnLabel = hasNext ? 'NEXT LEVEL  ▶' : '🎉 ALL COMPLETE!';
    const btnColor = hasNext ? 0x27ae60 : 0xf39c12;

    const btn = this.add.rectangle(400, 320, 220, 55, btnColor)
      .setStrokeStyle(2, 0x2c3e50)
      .setDepth(51)
      .setInteractive({ useHandCursor: true });
    const btnText = this.add.text(400, 320, btnLabel, {
      fontSize: '18px',
      fontFamily: 'Arial',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(52);

    if (hasNext) {
      btn.on('pointerover', () => btn.setFillStyle(0x219a52));
      btn.on('pointerout', () => btn.setFillStyle(btnColor));
      btn.on('pointerdown', () => this.loadNextLevel());
    }

    const restartBtn = this.add.rectangle(400, 390, 180, 45, 0x7f8c8d)
      .setStrokeStyle(2, 0x2c3e50)
      .setDepth(51)
      .setInteractive({ useHandCursor: true });
    const restartText = this.add.text(400, 390, 'Replay Level', {
      fontSize: '16px',
      fontFamily: 'Arial',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(52);
    restartBtn.on('pointerdown', () => this.restartLevel());

    this.overlayGroup.addMultiple([bg, title, btn, btnText, restartBtn, restartText]);
  }

  showFailOverlay() {
    const bg = this.add.rectangle(400, 300, 800, 600, 0x000000, 0).setDepth(50);
    this.tweens.add({ targets: bg, alpha: 0.55, duration: 300 });

    const title = this.add.text(400, 210, '💥 LEVEL FAILED!', {
      fontSize: '34px',
      fontFamily: 'Arial Black, Arial',
      fontStyle: 'bold',
      color: '#e74c3c',
    }).setOrigin(0.5).setDepth(51).setAlpha(0);
    this.tweens.add({ targets: title, alpha: 1, duration: 350 });

    const btn = this.add.rectangle(400, 320, 160, 55, 0xe74c3c)
      .setStrokeStyle(2, 0xc0392b)
      .setDepth(51)
      .setInteractive({ useHandCursor: true });
    const btnText = this.add.text(400, 320, 'RETRY', {
      fontSize: '22px',
      fontFamily: 'Arial Black, Arial',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(52);
    btn.on('pointerover', () => btn.setFillStyle(0xc0392b));
    btn.on('pointerout', () => btn.setFillStyle(0xe74c3c));
    btn.on('pointerdown', () => this.restartLevel());

    this.overlayGroup.addMultiple([bg, title, btn, btnText]);
  }

  clearOverlay() {
    for (const go of this.overlayGroup.getChildren()) {
      go.destroy();
    }
    this.overlayGroup.clear();
  }

  // -------------------------------------------------------------------------
  // Level navigation
  // -------------------------------------------------------------------------
  loadNextLevel() {
    const levels = this.registry.get('levels') || [];
    const idx = levels.indexOf(this.currentLevel);
    if (idx === -1 || idx >= levels.length - 1) return;
    this.doLoadLevel(levels[idx + 1]);
  }

  restartLevel() {
    fetch('/api/restart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: this.sessionId }),
    })
      .then(() => {
        this.clearOverlay();
        this.clearEntityMap();
        this.lastGameState = null;
      })
      .catch(err => console.warn('restart error:', err));
  }

  doLoadLevel(levelName) {
    fetch('/api/loadlevel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: this.sessionId, levelName }),
    })
      .then(() => {
        this.currentLevel = levelName;
        this.registry.set('currentLevel', levelName);
        this.clearOverlay();
        this.clearEntityMap();
        this.lastGameState = null;
      })
      .catch(err => console.warn('loadlevel error:', err));
  }

  clearEntityMap() {
    for (const entry of this.entityMap.values()) {
      entry.go.destroy();
    }
    this.entityMap.clear();
  }

  backToLobby() {
    this.clearOverlay();
    this.clearEntityMap();
    this.scene.start('PassphraseScene');
  }

  // -------------------------------------------------------------------------
  // Server communication
  // -------------------------------------------------------------------------
  sendInput(input) {
    fetch('/api/setinput', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: this.sessionId, playerId: this.playerId, input }),
    }).catch(err => console.warn('setinput error:', err));
  }

  sendInteract() {
    fetch('/api/interact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: this.sessionId, playerId: this.playerId }),
    }).catch(err => console.warn('interact error:', err));
  }

  // -------------------------------------------------------------------------
  // Debug comment overlay (toggle with C key)
  // -------------------------------------------------------------------------
  rebuildCommentOverlay() {
    for (const t of this.commentObjects) t.destroy();
    this.commentObjects = [];

    if (!this.commentMode || !this.lastGameState) return;

    for (const entity of this.lastGameState.entities) {
      if (entity.comment) {
        const t = this.add.text(entity.x, entity.y - 18, entity.comment, {
          fontSize: '11px',
          fontFamily: 'Arial',
          color: '#ffffff',
          backgroundColor: '#000000cc',
          padding: { x: 3, y: 2 },
        }).setDepth(80);
        this.commentObjects.push(t);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Phaser game config
// ---------------------------------------------------------------------------
const config = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  backgroundColor: '#87CEEB',
  parent: 'game-container',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: {
    activePointers: 4, // enable multi-touch for simultaneous D-pad buttons
  },
  scene: [BootScene, PassphraseScene, SessionScene, LevelSelectScene, WaitingScene, GameScene],
};

const game = new Phaser.Game(config); // eslint-disable-line no-unused-vars

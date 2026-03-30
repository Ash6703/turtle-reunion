// Turtle Reunion — Phaser 3 client
// Architecture: BootScene → LobbyScene → GameScene
// Server is untouched; all game logic remains server-authoritative.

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
// BootScene — preload sprites, show loading bar, transition to LobbyScene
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
    this.scene.start('LobbyScene');
  }
}

// ---------------------------------------------------------------------------
// LobbyScene — player selection, level picker, game start
// ---------------------------------------------------------------------------
class LobbyScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LobbyScene' });
    this.levels = [];
    this.selectedLevelIndex = 0;
    this.playerId = 1;
    this.playerBtns = [];
    this.levelNameText = null;
  }

  create() {
    // Sky-blue background
    this.add.rectangle(400, 300, 800, 600, 0x87ceeb);

    this.buildTitle();
    this.buildPlayerButtons();
    this.buildLevelPicker();
    this.buildStartButton();
    this.buildKeyboardHint();
    this.fetchLevels();
  }

  buildTitle() {
    // Animated turtle decoration
    const turtle = this.add.text(400, 80, '🐢  🐢', {
      fontSize: '40px',
    }).setOrigin(0.5);

    this.tweens.add({
      targets: turtle,
      y: 65,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Split-colour title
    const titleContainer = this.add.container(400, 140);
    const turtle1 = this.add.text(-120, 0, 'TURTLE', {
      fontSize: '48px',
      fontFamily: 'Arial Black, Arial',
      fontStyle: 'bold',
      color: '#e74c3c',
    }).setOrigin(0.5);
    const reunion = this.add.text(90, 0, 'REUNION', {
      fontSize: '48px',
      fontFamily: 'Arial Black, Arial',
      fontStyle: 'bold',
      color: '#3498db',
    }).setOrigin(0.5);
    titleContainer.add([turtle1, reunion]);

    this.add.text(400, 185, 'Two-player cooperative puzzle platformer', {
      fontSize: '14px',
      color: '#2c3e50',
      fontFamily: 'Arial',
    }).setOrigin(0.5);
  }

  buildPlayerButtons() {
    this.add.text(400, 230, 'Choose your player', {
      fontSize: '18px',
      color: '#2c3e50',
      fontFamily: 'Arial',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.playerBtns = [];
    const configs = [
      { id: 1, label: 'Player 1', color: 0x3498db, x: 270 },
      { id: 2, label: 'Player 2', color: 0x27ae60, x: 530 },
    ];

    for (const cfg of configs) {
      const isActive = cfg.id === this.playerId;
      const bg = this.add.rectangle(cfg.x, 280, 180, 50,
        isActive ? cfg.color : 0x95a5a6)
        .setStrokeStyle(isActive ? 3 : 1, 0x2c3e50)
        .setInteractive({ useHandCursor: true });

      const label = this.add.text(cfg.x, 280, cfg.label, {
        fontSize: '18px',
        fontFamily: 'Arial',
        fontStyle: 'bold',
        color: '#ffffff',
      }).setOrigin(0.5);

      bg.on('pointerdown', () => this.selectPlayer(cfg.id));
      bg.on('pointerover', () => { if (this.playerId !== cfg.id) bg.setFillStyle(0x7f8c8d); });
      bg.on('pointerout', () => { if (this.playerId !== cfg.id) bg.setFillStyle(0x95a5a6); });

      this.playerBtns.push({ id: cfg.id, bg, color: cfg.color });
    }
  }

  selectPlayer(id) {
    this.playerId = id;
    for (const btn of this.playerBtns) {
      const active = btn.id === id;
      btn.bg.setFillStyle(active ? btn.color : 0x95a5a6);
      btn.bg.setStrokeStyle(active ? 3 : 1, 0x2c3e50);
    }
  }

  buildLevelPicker() {
    this.add.text(400, 345, 'Select level', {
      fontSize: '18px',
      fontFamily: 'Arial',
      fontStyle: 'bold',
      color: '#2c3e50',
    }).setOrigin(0.5);

    // Prev arrow
    const prevBtn = this.add.text(270, 385, '◀', {
      fontSize: '24px',
      color: '#2c3e50',
      fontFamily: 'Arial',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    prevBtn.on('pointerdown', () => this.changeLevel(-1));
    prevBtn.on('pointerover', () => prevBtn.setColor('#e74c3c'));
    prevBtn.on('pointerout', () => prevBtn.setColor('#2c3e50'));

    // Current level name — updated in updateLevelText()
    this.levelNameText = this.add.text(400, 385, 'Loading...', {
      fontSize: '20px',
      fontFamily: 'Arial',
      fontStyle: 'bold',
      color: '#2c3e50',
      backgroundColor: '#ecf0f1',
      padding: { x: 12, y: 6 },
    }).setOrigin(0.5);

    // Next arrow
    const nextBtn = this.add.text(530, 385, '▶', {
      fontSize: '24px',
      color: '#2c3e50',
      fontFamily: 'Arial',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    nextBtn.on('pointerdown', () => this.changeLevel(1));
    nextBtn.on('pointerover', () => nextBtn.setColor('#e74c3c'));
    nextBtn.on('pointerout', () => nextBtn.setColor('#2c3e50'));
  }

  changeLevel(delta) {
    if (this.levels.length === 0) return;
    this.selectedLevelIndex = Phaser.Math.Wrap(
      this.selectedLevelIndex + delta, 0, this.levels.length
    );
    this.updateLevelText();
  }

  updateLevelText() {
    if (!this.levelNameText) return;
    const name = this.levels.length > 0
      ? this.levels[this.selectedLevelIndex]
      : 'Loading...';
    this.levelNameText.setText(name);
  }

  buildStartButton() {
    const btn = this.add.rectangle(400, 460, 220, 55, 0xe74c3c)
      .setStrokeStyle(2, 0xc0392b)
      .setInteractive({ useHandCursor: true });

    this.add.text(400, 460, 'START GAME  ▶', {
      fontSize: '20px',
      fontFamily: 'Arial',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5);

    btn.on('pointerover', () => btn.setFillStyle(0xc0392b));
    btn.on('pointerout', () => btn.setFillStyle(0xe74c3c));
    btn.on('pointerdown', () => this.startGame());
  }

  buildKeyboardHint() {
    this.add.text(400, 540, 'P1: Arrow Keys + Down to interact   |   P2: WASD + S to interact', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#2c3e50',
      alpha: 0.7,
    }).setOrigin(0.5);
  }

  fetchLevels() {
    fetch('/api/levels')
      .then(r => r.json())
      .then(data => {
        // Sort numerically: level1, level2, ..., level10, level11
        this.levels = (data.levels || []).sort((a, b) => {
          const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
          const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
          return numA - numB;
        });
        this.registry.set('levels', this.levels);
        this.updateLevelText();
      })
      .catch(err => {
        console.warn('Failed to fetch levels:', err);
        if (this.levelNameText) this.levelNameText.setText('level1');
      });
  }

  startGame() {
    if (this.levels.length === 0) return;
    const levelName = this.levels[this.selectedLevelIndex];

    this.registry.set('playerId', this.playerId);
    this.registry.set('currentLevel', levelName);

    fetch('/api/loadlevel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ levelName }),
    })
      .then(() => this.scene.start('GameScene'))
      .catch(err => {
        console.warn('Failed to load level:', err);
        // Start anyway — server may already have the level loaded
        this.scene.start('GameScene');
      });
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
    const r = 36;
    const depth = 100;

    const makeBtn = (x, y, label, onDown, onUp) => {
      const circle = this.add.circle(x, y, r, 0x000000, alpha)
        .setDepth(depth)
        .setInteractive();
      this.add.text(x, y, label, {
        fontSize: '22px',
        fontFamily: 'Arial',
        color: '#ffffff',
      }).setOrigin(0.5).setDepth(depth + 1);

      circle.on('pointerdown', () => {
        circle.setFillStyle(0x3498db, 0.75);
        onDown();
      });
      circle.on('pointerup', () => {
        circle.setFillStyle(0x000000, alpha);
        onUp();
      });
      circle.on('pointerout', () => {
        circle.setFillStyle(0x000000, alpha);
        onUp();
      });
    };

    // Left
    makeBtn(45, 530, '◀',
      () => { this.touchState.left = true; },
      () => { this.touchState.left = false; }
    );
    // Right
    makeBtn(135, 530, '▶',
      () => { this.touchState.right = true; },
      () => { this.touchState.right = false; }
    );
    // Jump (up)
    makeBtn(90, 480, '▲',
      () => { this.touchState.jump = true; },
      () => { this.touchState.jump = false; }
    );

    // Interact button (bottom-right, distinct red color)
    const interactCircle = this.add.circle(720, 530, r, 0xe74c3c, alpha)
      .setDepth(depth)
      .setInteractive();
    this.add.text(720, 530, 'ACT', {
      fontSize: '14px',
      fontFamily: 'Arial',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(depth + 1);

    interactCircle.on('pointerdown', () => {
      interactCircle.setFillStyle(0xc0392b, 0.85);
      this.sendInteract();
    });
    interactCircle.on('pointerup', () => interactCircle.setFillStyle(0xe74c3c, alpha));
    interactCircle.on('pointerout', () => interactCircle.setFillStyle(0xe74c3c, alpha));

    // Lobby button (top-right corner)
    const lobbyBtn = this.add.text(792, 8, '⬅ Lobby', {
      fontSize: '13px',
      fontFamily: 'Arial',
      color: '#ecf0f1',
      backgroundColor: '#00000066',
      padding: { x: 4, y: 2 },
    }).setOrigin(1, 0).setDepth(depth).setInteractive({ useHandCursor: true });
    lobbyBtn.on('pointerdown', () => this.backToLobby());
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

    fetch('/api/gamestate')
      .then(r => r.json())
      .then(data => {
        this.fetchInFlight = false;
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
      body: JSON.stringify({ levelName }),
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
    this.scene.start('LobbyScene');
  }

  // -------------------------------------------------------------------------
  // Server communication
  // -------------------------------------------------------------------------
  sendInput(input) {
    fetch('/api/setinput', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: this.playerId, input }),
    }).catch(err => console.warn('setinput error:', err));
  }

  sendInteract() {
    fetch('/api/interact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: this.playerId }),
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
  scene: [BootScene, LobbyScene, GameScene],
};

const game = new Phaser.Game(config); // eslint-disable-line no-unused-vars

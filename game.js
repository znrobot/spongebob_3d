const renderer = new ThreeRenderer("three-container");

var bgMusic = document.getElementById("bgMusic");
var musicToggle = document.getElementById("musicToggle");
var mouseTarget = null; // game coords {x, y} for mouse-driven movement
var mouseDown = false;

var musicPlaying = false;

var musicSources = [
  "Accordion.mp3",
];
var musicSourceIdx = 0;

function tryPlayMusic() {
  if (musicSourceIdx >= musicSources.length) {
    statusText.textContent = "未找到音乐文件，请将 spongebob_theme.mp3 放入游戏目录";
    musicToggle.textContent = "🔇";
    return;
  }
  bgMusic.src = musicSources[musicSourceIdx];
  bgMusic.play().then(function () {
    musicPlaying = true;
    musicToggle.textContent = "🔊";
  }).catch(function () {
    musicSourceIdx++;
    tryPlayMusic();
  });
}

musicToggle.addEventListener("click", function () {
  if (musicPlaying) {
    bgMusic.pause();
    musicToggle.textContent = "🔇";
    musicPlaying = false;
  } else {
    tryPlayMusic();
  }
});

const startButton = document.getElementById("startButton");
const rulesButton = document.getElementById("rulesButton");
const rulesOverlay = document.getElementById("rulesOverlay");
const closeRules = document.getElementById("closeRules");
const cameraViewOverlay = document.getElementById("cameraViewOverlay");
const confirmCameraView = document.getElementById("confirmCameraView");
const cvCharacter = document.getElementById("cvCharacter");
const cvDefault = document.getElementById("cvDefault");
const powerUpOverlay = document.getElementById("powerUpOverlay");
const confirmPowerUp = document.getElementById("confirmPowerUp");
const puMagnet = document.getElementById("puMagnet");
const puDoubleScore = document.getElementById("puDoubleScore");
const puDoubleSpeed = document.getElementById("puDoubleSpeed");
const watchAdButton = document.getElementById("watchAdButton");
const durationInput = document.getElementById("durationInput");
const initialHpInput = document.getElementById("initialHpInput");
const levelIndicator = document.getElementById("levelIndicator");
const levelDesc = document.getElementById("levelDesc");
const spongeScore = document.getElementById("spongeScore");
const patrickScore = document.getElementById("patrickScore");
const spongeHp = document.getElementById("spongeHp");
const patrickHp = document.getElementById("patrickHp");
const timerText = document.getElementById("timer");
const statusText = document.getElementById("statusText");
const touchCatchButton = document.getElementById("touchCatchButton");
const multiplayerPanel = document.getElementById("multiplayerPanel");
const createRoomButton = document.getElementById("createRoomButton");
const joinRoomButton = document.getElementById("joinRoomButton");
const copyRoomButton = document.getElementById("copyRoomButton");
const readyButton = document.getElementById("readyButton");
const roomCodeInput = document.getElementById("roomCodeInput");
const networkStatus = document.getElementById("networkStatus");
const levelSelectButton = document.getElementById("levelSelectButton");
const levelSelectOverlay = document.getElementById("levelSelectOverlay");
const closeLevelSelect = document.getElementById("closeLevelSelect");
const levelCards = document.getElementById("levelCards");
const levelSelectTitle = document.getElementById("levelSelectTitle");
const freePlayConfig = document.getElementById("freePlayConfig");
const freeOpponentBonus = document.getElementById("freeOpponentBonus");
const freeGiantJelly = document.getElementById("freeGiantJelly");
const freeBossMode = document.getElementById("freeBossMode");
const startFreePlayBtn = document.getElementById("startFreePlay");
const backToLevelCardsBtn = document.getElementById("backToLevelCards");
const freeplayAdvanceControls = document.getElementById("freeplayAdvanceControls");
const startFreePlayAdvance = document.getElementById("startFreePlayAdvance");
const pauseButton = document.getElementById("pauseButton");
const gameOverlayPause = document.getElementById("gameOverlayPause");
const gameOverlayEnd = document.getElementById("gameOverlayEnd");
const gameOverlayLevel = document.getElementById("gameOverlayLevel");
const gameOverlayWinner = document.getElementById("gameOverlayWinner");
const gameOverlayLevelText = document.getElementById("gameOverlayLevelText");

const completedLevels = new Set();
let level5LockClicks = 0;
let selectedPowerUp = null;
let pendingPowerUpCallback = null;

const keys = new Set();
const touchMoves = new Set();
let touchCatchHeld = false;
let animationId = 0;
let loopRunning = false;
let lastTime = 0;
let state = null;
let lastNetworkSync = 0;
const SEAWEED_HEIGHT = 78;
const SEAWEED_SAFE_SECONDS = 5;

const LEVELS = [
  { level: 1, desc: "普通水母", opponentBonus: false, giantJelly: false, bossMode: false },
  { level: 2, desc: "玩家互助", opponentBonus: true, giantJelly: false, bossMode: false },
  { level: 3, desc: "巨大水母", opponentBonus: false, giantJelly: true, bossMode: false },
  { level: 4, desc: "Boss", opponentBonus: false, giantJelly: true, bossMode: true },
  { level: 5, desc: "全部叠加", opponentBonus: true, giantJelly: true, bossMode: true },
  { level: 6, desc: "自由关卡", opponentBonus: false, giantJelly: false, bossMode: false, freePlay: true },
];

const multiplayer = {
  mode: "single",
  peer: null,
  conn: null,
  role: null,
  localReady: false,
  remoteReady: false,
  remoteInput: { left: false, right: false, up: false, down: false, catch: false },
  roomId: "",
  joinTimer: null,
};

const characters = {
  spongebob: {
    id: "spongebob",
    name: "海绵宝宝",
    color: "#ffe85c",
    accent: "#7a4e2a",
    x: 180,
    y: 280,
  },
  patrick: {
    id: "patrick",
    name: "派大星",
    color: "#ff8fa7",
    accent: "#63b45f",
    x: 760,
    y: 280,
  },
  karen: {
    id: "karen",
    name: "凯伦",
    color: "#7ec8e3",
    accent: "#2c5f8a",
    x: 180,
    y: 280,
  },
  plankton: {
    id: "plankton",
    name: "皮老板",
    color: "#4caf50",
    accent: "#1b5e20",
    x: 760,
    y: 280,
  },
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getOpponent(player) {
  return state.players.find((candidate) => candidate.id !== player.id);
}

function createPlayer(base, controlledByHuman, initialHp) {
  return {
    ...base,
    vx: 0,
    vy: 0,
    radius: 26,
    hp: initialHp,
    score: 0,
    invincible: 0,
    catchCooldown: 0,
    catchBonusCooldown: 0,
    inSeaweed: false,
    seaweedSafeTime: 0,
    controlledByHuman,
    remoteControlled: false,
    caughtFlash: 0,
    bonusFlash: 0,
    facingX: 0,     // facing direction in game coords (default: toward far ocean)
    facingY: -1,
  };
}

function isDoubleMode() {
  return document.querySelector("input[name='gameMode']:checked")?.value === "double";
}

function isNetworkHost() {
  return multiplayer.mode === "double" && multiplayer.role === "host";
}

function isNetworkGuest() {
  return multiplayer.mode === "double" && multiplayer.role === "guest";
}

function canSimulateGame() {
  return multiplayer.mode !== "double" || isNetworkHost();
}

function spawnJellyfish() {
  return {
    x: 90 + Math.random() * (960 - 180),
    y: 90 + Math.random() * (540 - 160),
    radius: 18 + Math.random() * 8,
    speed: 34 + Math.random() * 34,
    angle: Math.random() * Math.PI * 2,
    turnTimer: 0.5 + Math.random() * 1.8,
    shootTimer: 0.8 + Math.random() * 1.9,
    pulse: Math.random() * Math.PI * 2,
  };
}

function spawnGiantJellyfish(options = {}) {
  const radius = options.radius ?? 58;
  return {
    x: options.x ?? 960 / 2,
    y: options.y ?? 130,
    radius,
    vx: options.vx ?? (Math.random() < 0.5 ? -1 : 1) * (72 + Math.random() * 58),
    vy: options.vy ?? (Math.random() < 0.5 ? -1 : 1) * (48 + Math.random() * 48),
    pulse: 0,
    hits: 0,
    maxHits: options.maxHits ?? 10,
    points: options.points ?? 100,
    boss: Boolean(options.boss),
    contactCooldown: 0,
    shootTimer: 0.45,
    explodeFlash: 0,
  };
}

function resetGame() {
  freeplayAdvanceControls.hidden = true;
  multiplayer.mode = isDoubleMode() ? "double" : "single";
  if (multiplayer.mode === "double" && !isNetworkHost()) {
    statusText.textContent = "双人联机由房主开始游戏，请等待房主同步画面";
    return;
  }

  const selected = document.querySelector("input[name='player']:checked").value;
  const duration = clamp(Number(durationInput.value) || 60, 20, 300);
  const initialHp = clamp(Number(initialHpInput.value) || 10, 1, 99);
  durationInput.value = duration;
  initialHpInput.value = initialHp;

  showPowerUpSelect(function (powerUp) {
    const config = LEVELS[0];
    const spongePlayer = createPlayer(characters.spongebob, multiplayer.mode === "double" || selected === "spongebob", initialHp);
    const patrickPlayer = createPlayer(characters.patrick, selected === "patrick" && multiplayer.mode !== "double", initialHp);
    if (multiplayer.mode === "double") {
      patrickPlayer.remoteControlled = true;
    }

    state = {
      playerChoice: selected,
      players: [spongePlayer, patrickPlayer],
      jellyfish: Array.from({ length: 7 }, spawnJellyfish),
      bullets: [],
      remaining: duration,
      duration,
      initialHp,
      currentLevel: 1,
      gameMode: "jellyfish",
      opponentBonusEnabled: config.opponentBonus,
      giantJellyEnabled: config.giantJelly,
      bossModeEnabled: config.bossMode,
      bossActive: false,
      bossJellies: [],
      bossSpawnTimer: 0,
      bossDefeated: 0,
      giantJelly: null,
      giantJellyAwarded: false,
      powerUp: powerUp,
      running: true,
      paused: false,
      waitingForNextLevel: false,
      winner: "",
    };

    startButton.textContent = "重新开始";
    pauseButton.textContent = "⏸";
    pauseButton.classList.remove("is-paused");
    updateLevelHud();
    statusText.textContent = `第 1 关 — ${LEVELS[0].desc}！${buildStartHint()}`;
    startLoop();
    sendNetworkMessage({ type: "start" });
    sendSnapshot(true);
  });
}

function buildStartHint() {
  const targets = state.opponentBonusEnabled ? "水母或对方角色" : "水母";
  if (state.bossModeEnabled) {
    return `方向键或 WASD 移动，空格抓${targets}；打爆巨大水母后进入 Boss 关卡`;
  }
  return state.giantJellyEnabled
    ? `方向键或 WASD 移动，空格抓${targets}；最后 10 秒会出现巨大水母`
    : `方向键或 WASD 移动，空格抓${targets}`;
}

function showLevelComplete() {
  state.waitingForNextLevel = true;
  state.running = false;
  const nextLevel = state.currentLevel + 1;
  const nextConfig = LEVELS.find(function (l) { return l.level === nextLevel; });
  if (nextConfig && nextConfig.freePlay) {
    state.advancingToFreePlay = true;
    freeplayAdvanceControls.hidden = false;
    freeOpponentBonus.checked = false;
    freeGiantJelly.checked = false;
    freeBossMode.checked = false;
    startFreePlayAdvance.hidden = false;
  }
}

function confirmLevelComplete() {
  if (!state || !state.waitingForNextLevel) return;

  completedLevels.add(state.currentLevel);

  if (state.currentLevel >= LEVELS.length) {
    state.waitingForNextLevel = false;
    finishGame(false);
    return;
  }

  state.waitingForNextLevel = false;
  advanceToNextLevel();
}

function advanceToNextLevel() {
  freeplayAdvanceControls.hidden = true;
  const nextLevel = state.currentLevel + 1;

  const nextConfig = LEVELS.find(function (l) { return l.level === nextLevel; });
  if (!nextConfig) {
    finishGame(false);
    return;
  }

  if (!isLevelUnlocked(nextLevel)) {
    finishGame(false);
    statusText.textContent = state.winner + "（下一关未解锁，请到关卡选择页面查看）";
    return;
  }

  var fpOpponentBonus = freeOpponentBonus.checked;
  var fpGiantJelly = freeGiantJelly.checked;
  var fpBossMode = freeBossMode.checked;

  showPowerUpSelect(function (powerUp) {
    if (nextConfig.freePlay) {
      state.advancingToFreePlay = false;
      state.currentLevel = nextLevel;
      state.opponentBonusEnabled = fpOpponentBonus;
      state.giantJellyEnabled = fpGiantJelly;
      state.bossModeEnabled = fpBossMode;
      state.powerUp = powerUp;
      state.remaining = state.duration;
      state.running = true;
      state.paused = false;
      state.gameMode = "jellyfish";
      state.bossActive = false;
      state.bossJellies = [];
      state.bossSpawnTimer = 0;
      state.giantJelly = null;
      state.giantJellyAwarded = false;
      state.bullets = [];
      for (const player of state.players) {
        player.hp = state.initialHp;
        player.invincible = 0;
        player.catchCooldown = 0;
        player.catchBonusCooldown = 0;
      }
      updateLevelHud();
      var descParts2 = [];
      if (fpOpponentBonus) descParts2.push("对手加分");
      if (fpGiantJelly) descParts2.push("巨大水母");
      if (fpBossMode) descParts2.push("Boss");
      var desc2 = descParts2.length > 0 ? descParts2.join("+") : "无额外机制";
      levelIndicator.textContent = "可选";
      levelDesc.textContent = desc2;
      statusText.textContent = "第 6 关 — " + desc2 + "！" + buildStartHint();
      sendNetworkMessage({ type: "start" });
      sendSnapshot(true);
      return;
    }

    state.currentLevel = nextLevel;
    const config = nextConfig;
    state.opponentBonusEnabled = config.opponentBonus;
    state.giantJellyEnabled = config.giantJelly;
    state.bossModeEnabled = config.bossMode;
    state.powerUp = powerUp;
    state.remaining = state.duration;
    state.running = true;
    state.paused = false;
    state.gameMode = "jellyfish";
    state.bossActive = false;
    state.bossJellies = [];
    state.bossSpawnTimer = 0;
    state.giantJelly = null;
    state.giantJellyAwarded = false;
    state.bullets = [];
    for (const player of state.players) {
      player.hp = state.initialHp;
      player.invincible = 0;
      player.catchCooldown = 0;
      player.catchBonusCooldown = 0;
    }
    updateLevelHud();
    statusText.textContent = `第 ${state.currentLevel} 关 — ${config.desc}！${buildStartHint()}`;
    sendNetworkMessage({ type: "start" });
    sendSnapshot(true);
  });
}

function handleHuman(player, dt) {
  let dx = 0;
  let dy = 0;
  if (keys.has("ArrowLeft") || keys.has("a")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("d")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("w")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("s")) dy += 1;
  if (touchMoves.has("left")) dx -= 1;
  if (touchMoves.has("right")) dx += 1;
  if (touchMoves.has("up")) dy -= 1;
  if (touchMoves.has("down")) dy += 1;

  // Mouse-driven movement (not in character view, not during level wait)
  if (mouseTarget && !renderer.characterView && state && state.running && !state.waitingForNextLevel) {
    var mdx = mouseTarget.x - player.x;
    var mdy = mouseTarget.y - player.y;
    var mlen = Math.hypot(mdx, mdy);
    if (mlen > 8) {
      dx = mdx / mlen;
      dy = mdy / mlen;
    } else {
      dx = 0;
      dy = 0;
    }
  }

  // In character view, rotate input so UP=forward, DOWN=back, LEFT/RIGHT=strafe
  if (renderer.characterView && (dx !== 0 || dy !== 0)) {
    var fx = player.facingX;
    var fy = player.facingY;
    // Rotate (dx, dy) by the facing direction: forward key (dy=-1) maps to (fx, fy)
    var newDx = -dx * fy - dy * fx;
    var newDy = dx * fx - dy * fy;
    dx = newDx;
    dy = newDy;
  }

  const length = Math.hypot(dx, dy) || 1;
  var moveSpeed = hasPowerUp("doubleSpeed") ? 440 : 220;
  player.vx = (dx / length) * moveSpeed;
  player.vy = (dy / length) * moveSpeed;

  // Update facing direction from new velocity
  var speed = Math.hypot(player.vx, player.vy);
  if (speed > 5) {
    player.facingX = player.vx / speed;
    player.facingY = player.vy / speed;
  }

  if ((keys.has(" ") || keys.has("Enter") || touchCatchHeld) && player.catchCooldown <= 0) {
    tryCatch(player);
  }

  movePlayer(player, dt);
}

function handleRemotePlayer(player, dt) {
  if (player.hp <= 0) return;

  let dx = 0;
  let dy = 0;
  if (multiplayer.remoteInput.left) dx -= 1;
  if (multiplayer.remoteInput.right) dx += 1;
  if (multiplayer.remoteInput.up) dy -= 1;
  if (multiplayer.remoteInput.down) dy += 1;

  if (renderer.characterView && (dx !== 0 || dy !== 0)) {
    var fx = player.facingX;
    var fy = player.facingY;
    var newDx = -dx * fy - dy * fx;
    var newDy = dx * fx - dy * fy;
    dx = newDx;
    dy = newDy;
  }

  const length = Math.hypot(dx, dy) || 1;
  var moveSpeed = hasPowerUp("doubleSpeed") ? 440 : 220;
  player.vx = (dx / length) * moveSpeed;
  player.vy = (dy / length) * moveSpeed;

  var speed = Math.hypot(player.vx, player.vy);
  if (speed > 5) {
    player.facingX = player.vx / speed;
    player.facingY = player.vy / speed;
  }

  if (multiplayer.remoteInput.catch && player.catchCooldown <= 0) {
    tryCatch(player);
  }

  movePlayer(player, dt);
}

function getLocalInput() {
  return {
    left: keys.has("ArrowLeft") || keys.has("a") || touchMoves.has("left"),
    right: keys.has("ArrowRight") || keys.has("d") || touchMoves.has("right"),
    up: keys.has("ArrowUp") || keys.has("w") || touchMoves.has("up"),
    down: keys.has("ArrowDown") || keys.has("s") || touchMoves.has("down"),
    catch: keys.has(" ") || keys.has("Enter") || touchCatchHeld,
  };
}

function sendLocalInput() {
  if (!isNetworkGuest()) return;
  sendNetworkMessage({ type: "input", input: getLocalInput() });
}

function handleAi(player, dt) {
  if (player.hp <= 0) return;

  const opponent = getOpponent(player);
  let target = state.jellyfish
    .slice()
    .sort((a, b) => distance(player, a) - distance(player, b))[0];

  if (state.opponentBonusEnabled && opponent && opponent.hp > 0 && opponent.catchBonusCooldown <= 0) {
    const opponentDistance = distance(player, opponent);
    const jellyDistance = target ? distance(player, target) : Infinity;
    if (opponentDistance < Math.max(220, jellyDistance)) {
      target = opponent;
    }
  }

  let avoidX = 0;
  let avoidY = 0;
  for (const bullet of state.bullets) {
    const d = distance(player, bullet);
    if (d < 96) {
      avoidX += (player.x - bullet.x) / Math.max(d, 1);
      avoidY += (player.y - bullet.y) / Math.max(d, 1);
    }
  }

  if (target) {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const ax = dx / d + avoidX * 1.6;
    const ay = dy / d + avoidY * 1.6;
    const al = Math.hypot(ax, ay) || 1;
    player.vx = (ax / al) * 178;
    player.vy = (ay / al) * 178;

    if (d < player.radius + target.radius + 22 && player.catchCooldown <= 0) {
      tryCatch(player);
    }
  }

  movePlayer(player, dt);
}

function movePlayer(player, dt) {
  if (player.hp <= 0) {
    player.vx = 0;
    player.vy = 0;
    return;
  }

  if (player.voidFall === undefined) player.voidFall = 0;

  player.x = player.x + player.vx * dt;
  player.y = player.y + player.vy * dt;

  var offEdge = player.x < -10 || player.x > 970 || player.y < -10 || player.y > 550;

  // Once falling, never recover — keep sinking to death
  if (player.voidFall > 0 || offEdge) {
    player.voidFall += dt;
    player.vx *= 0.92;
    player.vy *= 0.92;
    if (player.voidFall >= 1.0) {
      player.hp = 0;
      player.vx = 0;
      player.vy = 0;
    }
  }
}

function isInSeaweed(player) {
  return player.y + player.radius * 0.5 >= 540 - SEAWEED_HEIGHT;
}

function updateSeaweedProtection(player, dt) {
  const nowInSeaweed = isInSeaweed(player);
  if (nowInSeaweed && !player.inSeaweed) {
    player.seaweedSafeTime = SEAWEED_SAFE_SECONDS;
  }
  if (!nowInSeaweed) {
    player.seaweedSafeTime = 0;
  }

  player.inSeaweed = nowInSeaweed;
  if (player.inSeaweed && player.seaweedSafeTime > 0) {
    player.seaweedSafeTime = Math.max(0, player.seaweedSafeTime - dt);
  }
}

function hasSeaweedProtection(player) {
  return player.inSeaweed && player.seaweedSafeTime > 0;
}

function tryCatch(player) {
  player.catchCooldown = 0.42;
  const catchRange = player.radius + 34;

  if (tryHitGiantJelly(player, catchRange)) {
    return;
  }

  if (tryCatchOpponentBonus(player, catchRange)) {
    return;
  }

  const index = state.jellyfish.findIndex((jelly) => distance(player, jelly) < catchRange + jelly.radius);
  if (index >= 0) {
    var points = hasPowerUp("doubleScore") ? 2 : 1;
    player.score += points;
    player.hp += 1;
    player.caughtFlash = 0.28;
    state.jellyfish.splice(index, 1, spawnJellyfish());
  }
}

function tryCatchOpponentBonus(player, catchRange) {
  if (!state.opponentBonusEnabled) {
    return false;
  }

  const opponent = getOpponent(player);
  if (!opponent || opponent.hp <= 0 || opponent.catchBonusCooldown > 0) {
    return false;
  }

  if (distance(player, opponent) < catchRange + opponent.radius) {
    var bonusPoints = hasPowerUp("doubleScore") ? 20 : 10;
    player.score += bonusPoints;
    player.caughtFlash = 0.35;
    player.bonusFlash = 0.7;
    opponent.catchBonusCooldown = 1.05;

    // Drag opponent into the void — launch toward nearest edge
    var distLeft = opponent.x;
    var distRight = 960 - opponent.x;
    var distTop = opponent.y;
    var distBot = 540 - opponent.y;
    var minDist = Math.min(distLeft, distRight, distTop, distBot);

    if (minDist === distLeft) {
      opponent.vx = -500; opponent.vy = 0;
    } else if (minDist === distRight) {
      opponent.vx = 500; opponent.vy = 0;
    } else if (minDist === distTop) {
      opponent.vx = 0; opponent.vy = -500;
    } else {
      opponent.vx = 0; opponent.vy = 500;
    }
    opponent.voidFall = 0; // start fresh fall

    statusText.textContent = `${player.name}把${opponent.name}拖入虚空，获得 ${bonusPoints} 分`;
    return true;
  }

  return false;
}

function tryHitGiantJelly(player, catchRange) {
  const giants = [state.giantJelly, ...state.bossJellies].filter(Boolean);
  const giant = giants.find(
    (candidate) =>
      candidate.contactCooldown <= 0 &&
      candidate.explodeFlash <= 0 &&
      distance(player, candidate) < catchRange + candidate.radius,
  );
  if (!giant) {
    return false;
  }

  hitGiantJelly(player, giant);
  return true;
}

function hitGiantJelly(player, giant) {
  if (!giant || giant.contactCooldown > 0 || giant.explodeFlash > 0) return;

  giant.hits += 1;
  giant.contactCooldown = 0.35;
  player.caughtFlash = 0.25;

  if (giant.hits >= giant.maxHits) {
    var gp = hasPowerUp("doubleScore") ? giant.points * 2 : giant.points;
    player.score += gp;
    player.bonusFlash = 1;
    giant.explodeFlash = 0.5;
    if (giant.boss) {
      state.bossDefeated += 1;
    } else {
      state.giantJellyAwarded = true;
    }
    var isEmp = giant.maxHits === 100;
    statusText.textContent = player.name + (isEmp ? "打爆皇帝水母" : "打爆巨大水母") + "，获得 " + gp + " 分";
  } else {
    var isEmp2 = giant.maxHits === 100;
    statusText.textContent = (isEmp2 ? "皇帝水母 " : "巨大水母 ") + giant.hits + "/" + giant.maxHits;
  }
}

function updateMagnetEffect(dt) {
  var magnetRange = 150;
  for (var i = 0; i < state.players.length; i++) {
    var player = state.players[i];
    if (player.hp <= 0) continue;
    for (var j = 0; j < state.jellyfish.length; j++) {
      var jelly = state.jellyfish[j];
      var d = distance(player, jelly);
      if (d < magnetRange && d > 1) {
        var pullStrength = (1 - d / magnetRange) * 120;
        var dx = player.x - jelly.x;
        var dy = player.y - jelly.y;
        var len = Math.hypot(dx, dy);
        jelly.x += (dx / len) * pullStrength * dt;
        jelly.y += (dy / len) * pullStrength * dt;
      }
    }
    if (state.giantJelly && state.giantJelly.explodeFlash <= 0) {
      var gd = distance(player, state.giantJelly);
      if (gd < magnetRange && gd > 1) {
        var gPull = (1 - gd / magnetRange) * 60;
        var gdx = player.x - state.giantJelly.x;
        var gdy = player.y - state.giantJelly.y;
        var glen = Math.hypot(gdx, gdy);
        state.giantJelly.x += (gdx / glen) * gPull * dt;
        state.giantJelly.y += (gdy / glen) * gPull * dt;
      }
    }
    for (var k = 0; k < state.bossJellies.length; k++) {
      var boss = state.bossJellies[k];
      if (boss.explodeFlash > 0) continue;
      var bd = distance(player, boss);
      if (bd < magnetRange && bd > 1) {
        var bPull = (1 - bd / magnetRange) * 60;
        var bdx = player.x - boss.x;
        var bdy = player.y - boss.y;
        var blen = Math.hypot(bdx, bdy);
        boss.x += (bdx / blen) * bPull * dt;
        boss.y += (bdy / blen) * bPull * dt;
      }
    }
  }
}

function updateJellyfish(dt) {
  for (const jelly of state.jellyfish) {
    jelly.turnTimer -= dt;
    jelly.shootTimer -= dt;
    jelly.pulse += dt * 6;

    if (jelly.turnTimer <= 0) {
      jelly.angle += -1.1 + Math.random() * 2.2;
      jelly.turnTimer = 0.6 + Math.random() * 1.6;
    }

    jelly.x += Math.cos(jelly.angle) * jelly.speed * dt;
    jelly.y += Math.sin(jelly.angle) * jelly.speed * dt;

    if (jelly.x < 36 || jelly.x > 960 - 36) jelly.angle = Math.PI - jelly.angle;
    if (jelly.y < 54 || jelly.y > 540 - 42) jelly.angle = -jelly.angle;
    jelly.x = clamp(jelly.x, 36, 960 - 36);
    jelly.y = clamp(jelly.y, 54, 540 - 42);

    if (jelly.shootTimer <= 0) {
      shootFrom(jelly);
      jelly.shootTimer = 1.2 + Math.random() * 2.1;
    }
  }
}

function updateGiantJelly(dt) {
  if (!state.giantJellyEnabled && !state.bossActive) return;

  if (!state.bossActive && !state.giantJelly && !state.giantJellyAwarded && state.remaining <= 10) {
    state.giantJelly = spawnGiantJellyfish({ x: 960 / 2, y: 130, vx: 92, vy: 58 });
    statusText.textContent = "巨大水母出现了，接触 10 下可获得 100 分";
  }

  const giant = state.giantJelly;
  if (giant) {
    updateOneGiantJelly(giant, dt);
    if (giant.explodeFlash <= 0 && state.giantJellyAwarded) {
      state.giantJelly = null;
      if (state.bossModeEnabled && !state.bossActive) {
        startBossStage();
      }
    }
  }

  if (state.bossActive) {
    updateBossStage(dt);
  }
}

function updateOneGiantJelly(giant, dt) {
  giant.pulse += dt * 5;
  giant.contactCooldown = Math.max(0, giant.contactCooldown - dt);

  if (giant.explodeFlash > 0) {
    giant.explodeFlash = Math.max(0, giant.explodeFlash - dt);
    return;
  }

  giant.shootTimer -= dt;
  if (giant.shootTimer <= 0) {
    var isEmperor = giant.maxHits === 100;
    shootFrom(giant, isEmperor ? 4 : 2);
    giant.shootTimer = giant.boss ? 0.45 + Math.random() * 0.55 : 0.6 + Math.random() * 1.05;
    if (isEmperor) giant.shootTimer *= 0.6;
  }

  giant.x += giant.vx * dt;
  giant.y += giant.vy * dt;
  if (giant.x < giant.radius + 20 || giant.x > 960 - giant.radius - 20) giant.vx *= -1;
  if (giant.y < giant.radius + 36 || giant.y > 540 - giant.radius - 34) giant.vy *= -1;
  giant.x = clamp(giant.x, giant.radius + 20, 960 - giant.radius - 20);
  giant.y = clamp(giant.y, giant.radius + 36, 540 - giant.radius - 34);

  for (const player of state.players) {
    if (player.hp > 0 && distance(player, giant) < player.radius + giant.radius) {
      hitGiantJelly(player, giant);
      break;
    }
  }
}

function startBossStage() {
  state.bossActive = true;
  state.bullets = [];
  state.bossSpawnTimer = 0;
  state.bossJellies = Array.from({ length: 5 }, (_, index) =>
    spawnGiantJellyfish({
      boss: true,
      x: 160 + index * 155,
      y: 96 + (index % 2) * 118,
      radius: 46 + Math.random() * 12,
      maxHits: 10,
      points: 100,
    }),
  );
  statusText.textContent = `Boss 关卡开始：剩余 ${Math.ceil(state.remaining)} 秒，派大星也在`;
}

function updateBossStage(dt) {
  state.bossSpawnTimer -= dt;
  if (state.bossSpawnTimer <= 0 && state.bossJellies.length < 9) {
    state.bossJellies.push(
      spawnGiantJellyfish({
        boss: true,
        x: 100 + Math.random() * (960 - 200),
        y: 80 + Math.random() * 230,
        radius: 44 + Math.random() * 16,
        maxHits: 10,
        points: 100,
      }),
    );
    state.bossSpawnTimer = 4.5 + Math.random() * 3;
  }

  for (const giant of state.bossJellies) {
    updateOneGiantJelly(giant, dt);
  }
  state.bossJellies = state.bossJellies.filter((giant) => giant.explodeFlash > 0 || giant.hits < giant.maxHits);
}

function shootFrom(jelly, attackMultiplier = 1) {
  const livePlayers = state.players.filter((player) => player.hp > 0);
  if (!livePlayers.length) return;
  const target = livePlayers.sort((a, b) => distance(jelly, a) - distance(jelly, b))[0];
  const dx = target.x - jelly.x;
  const dy = target.y - jelly.y;
  const length = Math.hypot(dx, dy) || 1;
  state.bullets.push({
    x: jelly.x,
    y: jelly.y,
    vx: (dx / length) * 235 * attackMultiplier,
    vy: (dy / length) * 235 * attackMultiplier,
    radius: 7 * attackMultiplier,
    life: 2.4,
    power: attackMultiplier,
  });
}

function updateBullets(dt) {
  for (const bullet of state.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;

    for (const player of state.players) {
      if (player.hp > 0 && player.invincible <= 0 && distance(player, bullet) < player.radius + bullet.radius) {
        if (hasSeaweedProtection(player)) {
          bullet.life = 0;
          player.caughtFlash = 0.16;
          continue;
        }
        player.hp = Math.max(0, player.hp - (bullet.power || 1));
        player.invincible = 1.1;
        bullet.life = 0;
      }
    }
  }
  state.bullets = state.bullets.filter(
    (bullet) =>
      bullet.life > 0 &&
      bullet.x > -20 &&
      bullet.x < 960 + 20 &&
      bullet.y > -20 &&
      bullet.y < 540 + 20,
  );
}

function update(dt) {
  if (state.paused) return;
  if (state.gameMode === "redlight") {
    updateRedLight(dt);
    return;
  }

  state.remaining = Math.max(0, state.remaining - dt);

  for (const player of state.players) {
    player.invincible = Math.max(0, player.invincible - dt);
    player.catchCooldown = Math.max(0, player.catchCooldown - dt);
    player.catchBonusCooldown = Math.max(0, player.catchBonusCooldown - dt);
    player.caughtFlash = Math.max(0, player.caughtFlash - dt);
    player.bonusFlash = Math.max(0, player.bonusFlash - dt);
    if (player.remoteControlled && isNetworkHost()) handleRemotePlayer(player, dt);
    else if (player.controlledByHuman) handleHuman(player, dt);
    else handleAi(player, dt);
    updateSeaweedProtection(player, dt);
  }

  if (hasPowerUp("magnet")) updateMagnetEffect(dt);

  updateJellyfish(dt);
  updateGiantJelly(dt);
  updateBullets(dt);
  updateHud();

  const allDown = state.players.every((player) => player.hp <= 0);
  if (allDown) {
    finishGame(true);
    return;
  }
  if (state.remaining <= 0) {
    showLevelComplete();
  }
}

function finishGame(allDown) {
  state.running = false;
  const [sponge, patrick] = state.players;
  if (sponge.score === patrick.score) state.winner = "平局";
  else state.winner = sponge.score > patrick.score ? "海绵宝宝获胜" : "派大星获胜";
  const levelText = `到达第 ${state.currentLevel} 关`;
  statusText.textContent = allDown ? `双方生命耗尽，${state.winner}（${levelText}）` : `${state.winner}（${levelText}）`;
}

function updateLevelHud() {
  const config = LEVELS.find(function (l) { return l.level === state.currentLevel; }) || LEVELS[0];
  levelIndicator.textContent = state.currentLevel + " / " + LEVELS.length;
  levelDesc.textContent = config.desc;
}

function updateHud() {
  const [sponge, patrick] = state.players;
  spongeScore.textContent = sponge.score;
  patrickScore.textContent = patrick.score;
  spongeHp.textContent = `生命 ${sponge.hp}`;
  patrickHp.textContent = `生命 ${patrick.hp}`;
  var puLabel = "";
  if (state.powerUp === "all") puLabel = " 🧲✖️2⚡";
  else if (hasPowerUp("magnet")) puLabel = " 🧲";
  else if (hasPowerUp("doubleScore")) puLabel = " ✖️2";
  else if (hasPowerUp("doubleSpeed")) puLabel = " ⚡";
  timerText.textContent = `${Math.ceil(state.remaining)} | 第${state.currentLevel}关${puLabel}`;
  if (state.bossActive) {
    timerText.textContent = `${Math.ceil(state.remaining)} | Boss ${state.bossJellies.length}${puLabel}`;
    return;
  }
  if (state.giantJelly && state.giantJelly.explodeFlash <= 0) {
    var isEmp = state.giantJelly.maxHits === 100;
    timerText.textContent = Math.ceil(state.remaining) + " | " + (isEmp ? "皇帝 " : "巨大 ") + state.giantJelly.hits + "/" + state.giantJelly.maxHits + puLabel;
  }
}












function draw() {
  if (renderer) renderer.render(state);
  updateOverlays();
}

function updateOverlays() {
  gameOverlayPause.hidden = !state || !state.paused;
  gameOverlayEnd.hidden = !state || state.running;
  gameOverlayLevel.hidden = !state || !state.waitingForNextLevel;

  if (state && !state.running && state.winner) {
    gameOverlayWinner.textContent = state.winner;
  }
  if (state && state.waitingForNextLevel) {
    const isLast = state.currentLevel >= LEVELS.length;
    if (state.currentLevel === 8) {
      gameOverlayLevelText.textContent = "第八关完成！";
    } else {
      gameOverlayLevelText.textContent = isLast ? "全部通关！" : "第 " + state.currentLevel + " 关完成！";
    }
  }
}


function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;

  sendLocalInput();
  if (state?.running && canSimulateGame()) {
    update(dt);
    sendSnapshot(false);
  }
  draw();

  animationId = requestAnimationFrame(loop);
}

function startLoop() {
  lastTime = performance.now();
  if (!loopRunning) {
    loopRunning = true;
    animationId = requestAnimationFrame(loop);
  }
}

function peerIdFromCode(code) {
  return `spongebob-${code.trim().toLowerCase()}`;
}

function makeRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function setNetworkStatus(text) {
  networkStatus.textContent = text;
}

function updateMultiplayerUi() {
  multiplayer.mode = isDoubleMode() ? "double" : "single";
  multiplayerPanel.hidden = multiplayer.mode !== "double";

  if (multiplayer.mode !== "double") {
    startButton.disabled = false;
    startButton.textContent = "开始游戏";
    return;
  }

  const connected = Boolean(multiplayer.conn?.open);
  joinRoomButton.disabled = isNetworkHost();
  readyButton.disabled = !connected;
  if (!multiplayer.role) {
    startButton.disabled = true;
    startButton.textContent = "等待联机";
  } else if (isNetworkGuest()) {
    startButton.disabled = true;
    startButton.textContent = "等待房主";
  } else {
    startButton.disabled = !(connected && multiplayer.localReady && multiplayer.remoteReady);
    startButton.textContent = startButton.disabled ? "等待双方准备" : "开始游戏";
  }
  readyButton.textContent = multiplayer.localReady ? "已准备" : "我准备好了";
}

function formatPeerError(error) {
  const type = error?.type || "";
  if (type === "peer-unavailable") {
    return "找不到这个房间。请确认房主已经创建成功，并完整复制房间码。";
  }
  if (type === "unavailable-id") {
    return "这个房间码已被占用，请重新创建房间。";
  }
  if (type === "network" || type === "server-error" || type === "socket-error") {
    return "联机服务器暂时连不上，请换个网络或稍后重试。";
  }
  if (type === "browser-incompatible") {
    return "当前浏览器不支持 WebRTC 联机，请换 Chrome、Safari 或 Edge。";
  }
  return error?.message || type || "未知联机错误";
}

function ensurePeer(peerId) {
  if (!window.Peer) {
    setNetworkStatus("联机模块未加载，请检查网络后刷新页面。");
    return null;
  }
  if (multiplayer.peer && !multiplayer.peer.destroyed) {
    multiplayer.peer.destroy();
  }
  multiplayer.peer = peerId ? new Peer(peerId) : new Peer(undefined);
  multiplayer.peer.on("error", (error) => {
    setNetworkStatus(`连接错误：${formatPeerError(error)}`);
    if (isNetworkHost() && error?.type === "unavailable-id") {
      setNetworkStatus("这个房间号刚好被占用，请再点一次创建房间。");
      multiplayer.role = null;
      multiplayer.roomId = "";
      roomCodeInput.value = "";
      updateMultiplayerUi();
    }
  });
  return multiplayer.peer;
}

function attachConnection(conn) {
  multiplayer.conn = conn;
  conn.on("open", () => {
    clearTimeout(multiplayer.joinTimer);
    setNetworkStatus(isNetworkHost() ? `玩家 2 已加入房间 ${multiplayer.roomId}，双方点击准备后开始。` : "已加入房间，点击准备等待房主开始。");
    sendNetworkMessage({ type: "hello", role: multiplayer.role });
    updateMultiplayerUi();
  });
  conn.on("data", handleNetworkMessage);
  conn.on("close", () => {
    clearTimeout(multiplayer.joinTimer);
    setNetworkStatus("联机已断开，请重新创建或加入房间。");
    multiplayer.conn = null;
    multiplayer.remoteReady = false;
    updateMultiplayerUi();
  });
}

function createRoom() {
  multiplayer.mode = "double";
  multiplayer.role = "host";
  multiplayer.localReady = false;
  multiplayer.remoteReady = false;
  multiplayer.roomId = makeRoomCode();
  roomCodeInput.value = multiplayer.roomId;
  const peer = ensurePeer(peerIdFromCode(multiplayer.roomId));
  if (!peer) return;
  peer.on("open", () => {
    setNetworkStatus(`房间已创建：${multiplayer.roomId}。房主已在房间里，不要再点加入；让第二个玩家输入这个房间码。`);
    updateMultiplayerUi();
  });
  peer.on("connection", (conn) => {
    if (multiplayer.conn?.open) {
      conn.close();
      return;
    }
    attachConnection(conn);
  });
  updateMultiplayerUi();
}

function joinRoom() {
  if (isNetworkHost()) {
    setNetworkStatus("你已经是房主并在房间里了，请等待另一个玩家加入。");
    return;
  }

  const code = roomCodeInput.value.trim().toUpperCase();
  if (!code) {
    setNetworkStatus("请输入房间码。");
    return;
  }

  multiplayer.mode = "double";
  multiplayer.role = "guest";
  multiplayer.localReady = false;
  multiplayer.remoteReady = false;
  multiplayer.roomId = code;
  const peer = ensurePeer();
  if (!peer) return;
  peer.on("open", () => {
    attachConnection(peer.connect(peerIdFromCode(code), { reliable: true }));
    clearTimeout(multiplayer.joinTimer);
    multiplayer.joinTimer = setTimeout(() => {
      if (!multiplayer.conn?.open) {
        setNetworkStatus("还没有连上房间。请确认房主页面保持打开，并且输入的是最新 6 位房间码。");
      }
    }, 7000);
    setNetworkStatus("正在加入房间...");
  });
  updateMultiplayerUi();
}

async function copyRoomCode() {
  const code = roomCodeInput.value.trim();
  if (!code) {
    setNetworkStatus("还没有房间码可复制。");
    return;
  }

  try {
    await navigator.clipboard.writeText(code);
    setNetworkStatus("房间码已复制，可以发给另一个玩家。");
  } catch {
    roomCodeInput.select();
    setNetworkStatus("已选中房间码，请手动复制。");
  }
}

function setReady() {
  if (!multiplayer.conn?.open) return;
  multiplayer.localReady = true;
  sendNetworkMessage({ type: "ready", ready: true });
  setNetworkStatus(isNetworkHost() ? "你已准备，等待玩家 2 准备。" : "你已准备，等待房主开始。");
  updateMultiplayerUi();
}

function sendNetworkMessage(message) {
  if (multiplayer.conn?.open) {
    multiplayer.conn.send(message);
  }
}

function handleNetworkMessage(message) {
  if (!message || typeof message !== "object") return;

  if (message.type === "ready") {
    multiplayer.remoteReady = Boolean(message.ready);
    if (isNetworkHost() && multiplayer.localReady && multiplayer.remoteReady) {
      setNetworkStatus("双方已准备，可以开始游戏。");
    } else {
      setNetworkStatus("对方已准备。");
    }
    updateMultiplayerUi();
    return;
  }

  if (message.type === "input" && isNetworkHost()) {
    multiplayer.remoteInput = {
      left: Boolean(message.input?.left),
      right: Boolean(message.input?.right),
      up: Boolean(message.input?.up),
      down: Boolean(message.input?.down),
      catch: Boolean(message.input?.catch),
    };
    return;
  }

  if (message.type === "start" && isNetworkGuest()) {
    setNetworkStatus("房主已开始游戏。");
    startLoop();
    return;
  }

  if (message.type === "snapshot" && isNetworkGuest()) {
    state = message.state;
    if (state?.running) {
      startLoop();
    }
    draw();
    return;
  }
}

function sendSnapshot(force) {
  if (!isNetworkHost() || !state) return;
  const now = performance.now();
  if (!force && now - lastNetworkSync < 50) return;
  lastNetworkSync = now;
  sendNetworkMessage({ type: "snapshot", state });
}

function isLevelUnlocked(levelNum) {
  if (levelNum === 1) return true;
  if (levelNum === 5) return completedLevels.has(4) && level5LockClicks >= 5;
  if (levelNum === 6) return completedLevels.has(5);
  return completedLevels.has(levelNum - 1);
}

function renderLevelCards() {
  levelCards.innerHTML = "";
  for (let li = 0; li < LEVELS.length; li += 1) {
    const config = LEVELS[li];
    const lv = config.level;
    const unlocked = isLevelUnlocked(lv);
    const beaten = completedLevels.has(lv);
    const secretLock = lv === 5 && completedLevels.has(4) && !unlocked;

    const card = document.createElement("div");
    card.className = "level-card" + (unlocked ? "" : " locked");

    let lockHtml = "";
    if (!unlocked) {
      lockHtml = secretLock
        ? '<span class="lock-icon secret-lock" title="点击锁 5 次解锁">🔒</span>'
        : '<span class="lock-icon">🔒</span>';
    }

    card.innerHTML =
      lockHtml +
      '<span class="level-num">第 ' + lv + ' 关</span>' +
      '<span class="level-desc">' + config.desc + '</span>' +
      (beaten ? '<span class="level-badge">已通关</span>' : "") +
      (unlocked && !beaten ? '<span class="level-badge" style="background:#fff3cd;color:#8a6d14">进行中</span>' : "");

    if (unlocked) {
      card.addEventListener("click", function () {
        if (config.freePlay) {
          levelSelectOverlay.hidden = true;
          freeOpponentBonus.checked = false;
          freeGiantJelly.checked = false;
          freeBossMode.checked = false;
          freeplayAdvanceControls.hidden = false;
          startFreePlayAdvance.hidden = false;
          startFreePlayAdvance.textContent = "开始第六关";
        } else {
          startLevel(lv);
        }
      });
    }

    if (secretLock) {
      var lockIcon = card.querySelector(".secret-lock");
      lockIcon.addEventListener("click", function (event) {
        event.stopPropagation();
        level5LockClicks += 1;
        lockIcon.style.transform = "scale(1.2)";
        setTimeout(function () { lockIcon.style.transform = ""; }, 150);
        if (level5LockClicks >= 5) {
          level5LockClicks = 5;
          renderLevelCards();
        }
      });
    }

    levelCards.appendChild(card);
  }
}

function showFreePlayConfig() {
  levelSelectTitle.textContent = "第六关 — 可选择关卡";
  levelCards.hidden = true;
  freePlayConfig.hidden = false;
  closeLevelSelect.hidden = true;
  freeOpponentBonus.checked = false;
  freeGiantJelly.checked = false;
  freeBossMode.checked = false;
  freeplayAdvanceControls.hidden = false;
  startFreePlayAdvance.hidden = true;
}

function hideFreePlayConfig() {
  levelSelectTitle.textContent = "选择关卡";
  levelCards.hidden = false;
  freePlayConfig.hidden = true;
  closeLevelSelect.hidden = false;
  freeplayAdvanceControls.hidden = true;
}

function showPowerUpSelect(callback) {
  selectedPowerUp = null;
  pendingPowerUpCallback = callback;
  document.querySelectorAll(".powerup-card").forEach(function (c) { c.classList.remove("selected"); });
  confirmPowerUp.disabled = true;
  confirmPowerUp.textContent = "选择增幅后开始";
  powerUpOverlay.hidden = false;
}

function selectPowerUpCard(power) {
  selectedPowerUp = power;
  document.querySelectorAll(".powerup-card").forEach(function (c) {
    c.classList.toggle("selected", c.dataset.power === power);
  });
  confirmPowerUp.disabled = false;
  confirmPowerUp.textContent = "选择增幅后开始";
}

confirmPowerUp.addEventListener("click", function () {
  if (!selectedPowerUp || !pendingPowerUpCallback) return;
  powerUpOverlay.hidden = true;
  var cb = pendingPowerUpCallback;
  pendingPowerUpCallback = null;
  cb(selectedPowerUp);
});

puMagnet.addEventListener("click", function () { selectPowerUpCard("magnet"); });
puDoubleScore.addEventListener("click", function () { selectPowerUpCard("doubleScore"); });
puDoubleSpeed.addEventListener("click", function () { selectPowerUpCard("doubleSpeed"); });

watchAdButton.addEventListener("click", function () {
  powerUpOverlay.hidden = true;
  var cb = pendingPowerUpCallback;
  pendingPowerUpCallback = null;
  cb("all");
});

// Camera view choice (level 1 only)
var selectedCameraView = "default";
var pendingCameraViewCallback = null;

function showCameraViewChoice(callback) {
  selectedCameraView = "default";
  pendingCameraViewCallback = callback;
  cvCharacter.classList.remove("selected");
  cvDefault.classList.add("selected");
  cameraViewOverlay.hidden = false;
}

cvCharacter.addEventListener("click", function () {
  selectedCameraView = "character";
  cvCharacter.classList.add("selected");
  cvDefault.classList.remove("selected");
});

cvDefault.addEventListener("click", function () {
  selectedCameraView = "default";
  cvDefault.classList.add("selected");
  cvCharacter.classList.remove("selected");
});

confirmCameraView.addEventListener("click", function () {
  if (!pendingCameraViewCallback) return;
  cameraViewOverlay.hidden = true;
  var cb = pendingCameraViewCallback;
  pendingCameraViewCallback = null;
  renderer.characterView = (selectedCameraView === "character");
  cb();
});

function hasPowerUp(type) {
  return state && (state.powerUp === type || state.powerUp === "all");
}

function startFreePlay() {
  const config = {
    opponentBonus: freeOpponentBonus.checked,
    giantJelly: freeGiantJelly.checked,
    bossMode: freeBossMode.checked,
  };

  if (multiplayer.mode === "double" && !isNetworkHost()) {
    setNetworkStatus("双人联机由房主选择关卡。");
    return;
  }

  const descParts = [];
  if (config.opponentBonus) descParts.push("对手加分");
  if (config.giantJelly) descParts.push("巨大水母");
  if (config.bossMode) descParts.push("Boss");
  const desc = descParts.length > 0 ? descParts.join("+") : "无额外机制";

  // Advancing from previous level — apply config to existing state
  if (state && state.advancingToFreePlay) {
    showPowerUpSelect(function (powerUp) {
      state.advancingToFreePlay = false;
      state.waitingForNextLevel = false;
      completedLevels.add(5);
      state.currentLevel = 6;
      state.opponentBonusEnabled = config.opponentBonus;
      state.giantJellyEnabled = config.giantJelly;
      state.bossModeEnabled = config.bossMode;
      state.powerUp = powerUp;
      state.remaining = state.duration;
      state.running = true;
      state.paused = false;
      state.gameMode = "jellyfish";
      state.bossActive = false;
      state.bossJellies = [];
      state.bossSpawnTimer = 0;
      state.giantJelly = null;
      state.giantJellyAwarded = false;
      state.bullets = [];
      for (var pi = 0; pi < state.players.length; pi++) {
        state.players[pi].hp = state.initialHp;
        state.players[pi].invincible = 0;
        state.players[pi].catchCooldown = 0;
        state.players[pi].catchBonusCooldown = 0;
      }
      pauseButton.textContent = "⏸";
      pauseButton.classList.remove("is-paused");
      levelIndicator.textContent = "可选";
      levelDesc.textContent = desc;
      statusText.textContent = `可选择关卡 — ${desc}！${buildStartHint()}`;
      levelSelectOverlay.hidden = true;
      hideFreePlayConfig();
      startLoop();
      sendNetworkMessage({ type: "start" });
      sendSnapshot(true);
    });
    return;
  }

  // Fresh start from level select
  showPowerUpSelect(function (powerUp) {
    const selected = document.querySelector("input[name='player']:checked").value;
    const duration = clamp(Number(durationInput.value) || 60, 20, 300);
    const initialHp = clamp(Number(initialHpInput.value) || 10, 1, 99);
    durationInput.value = duration;
    initialHpInput.value = initialHp;

    const spongePlayer = createPlayer(characters.spongebob, multiplayer.mode === "double" || selected === "spongebob", initialHp);
    const patrickPlayer = createPlayer(characters.patrick, selected === "patrick" && multiplayer.mode !== "double", initialHp);
    if (multiplayer.mode === "double") {
      patrickPlayer.remoteControlled = true;
    }

    state = {
      playerChoice: selected,
      players: [spongePlayer, patrickPlayer],
      jellyfish: Array.from({ length: 7 }, spawnJellyfish),
      bullets: [],
      remaining: duration,
      duration,
      initialHp,
      currentLevel: 6,
      gameMode: "jellyfish",
      opponentBonusEnabled: config.opponentBonus,
      giantJellyEnabled: config.giantJelly,
      bossModeEnabled: config.bossMode,
      powerUp: powerUp,
      bossActive: false,
      bossJellies: [],
      bossSpawnTimer: 0,
      bossDefeated: 0,
      giantJelly: null,
      giantJellyAwarded: false,
      running: true,
      paused: false,
      waitingForNextLevel: false,
      winner: "",
    };

    startButton.textContent = "重新开始";
    pauseButton.textContent = "⏸";
    pauseButton.classList.remove("is-paused");
  updateLevelHud();
  levelIndicator.textContent = "可选";
  levelDesc.textContent = desc;
  statusText.textContent = `可选择关卡 — ${desc}！${buildStartHint()}`;
    levelSelectOverlay.hidden = true;
    hideFreePlayConfig();
    startLoop();
    sendNetworkMessage({ type: "start" });
    sendSnapshot(true);
  });
}

function updateRedLight(dt) {
  state.remaining = Math.max(0, state.remaining - dt);
  const rl = state.rl;

  rl.phaseTimer -= dt;

  if (rl.phase === "green" && rl.phaseTimer <= 0) {
    rl.phase = "turning";
    rl.phaseTimer = 0.65;
    statusText.textContent = "皮老板要转身了……";
  } else if (rl.phase === "turning" && rl.phaseTimer <= 0) {
    rl.phase = "red";
    rl.phaseTimer = 1.8 + Math.random() * 2.5;
    rl.playerSnapshots = {};
    rl.playerCaught = {};
    for (const player of state.players) {
      if (player.hp <= 0) continue;
      rl.playerSnapshots[player.id] = { x: player.x, y: player.y };
      rl.playerCaught[player.id] = false;
    }
    statusText.textContent = "🔴 红灯！不许动！";
  } else if (rl.phase === "red" && rl.phaseTimer <= 0) {
    rl.phase = "green";
    rl.phaseTimer = 2.5 + Math.random() * 3;
    for (const player of state.players) {
      if (player.hp <= 0) continue;
      if (!rl.playerCaught[player.id]) {
        player.score += 1;
        player.hp += 1;
        player.bonusFlash = 0.6;
        statusText.textContent = `${player.name} 没动！+1 分 +1 生命`;
      }
    }
  }

  for (const player of state.players) {
    player.invincible = Math.max(0, player.invincible - dt);
    player.caughtFlash = Math.max(0, player.caughtFlash - dt);
    player.bonusFlash = Math.max(0, player.bonusFlash - dt);
    player.catchCooldown = 0;
    player.catchBonusCooldown = 0;

    if (player.hp <= 0) continue;

    if (player.remoteControlled && isNetworkHost()) {
      moveRedLightPlayer(player, dt, rl);
    } else if (player.controlledByHuman) {
      moveRedLightPlayer(player, dt, rl);
    } else {
      handleRedLightAi(player, dt, rl);
    }
  }

  for (const player of state.players) {
    if (player.hp <= 0) continue;
    if (distance(player, rl.plankton) < player.radius + 30) {
      player.score += 10;
      player.bonusFlash = 1;
      player.x = player.id === "spongebob" ? 960 * 0.35 : 960 * 0.65;
      player.y = 540 - 90;
      statusText.textContent = `${player.name} 摸到皮老板 +10 分！退回起点`;
    }
  }

  updateHud();

  const allDown = state.players.every(function (p) { return p.hp <= 0; });
  if (allDown) { finishGame(true); return; }
  if (state.remaining <= 0) { showLevelComplete(); }
}

function moveRedLightPlayer(player, dt, rl) {
  var dx = 0, dy = 0;
  if (player.controlledByHuman) {
    if (keys.has("ArrowLeft") || keys.has("a")) dx -= 1;
    if (keys.has("ArrowRight") || keys.has("d")) dx += 1;
    if (keys.has("ArrowUp") || keys.has("w")) dy -= 1;
    if (keys.has("ArrowDown") || keys.has("s")) dy += 1;
    if (touchMoves.has("left")) dx -= 1;
    if (touchMoves.has("right")) dx += 1;
    if (touchMoves.has("up")) dy -= 1;
    if (touchMoves.has("down")) dy += 1;
  } else {
    // Remote input
    if (multiplayer.remoteInput.left) dx -= 1;
    if (multiplayer.remoteInput.right) dx += 1;
    if (multiplayer.remoteInput.up) dy -= 1;
    if (multiplayer.remoteInput.down) dy += 1;
  }

  var length = Math.hypot(dx, dy) || 1;
  player.vx = (dx / length) * 200;
  player.vy = (dy / length) * 200;

  if (rl.phase === "red") {
    var snap = rl.playerSnapshots[player.id];
    if (snap && !rl.playerCaught[player.id]) {
      var moved = Math.hypot(player.x + player.vx * dt - snap.x, player.y + player.vy * dt - snap.y);
      if (moved > 6) {
        rl.playerCaught[player.id] = true;
        player.hp = Math.max(0, player.hp - 1);
        player.invincible = 1;
        player.caughtFlash = 0.4;
        var dx2 = player.x - rl.plankton.x;
        var dy2 = player.y - rl.plankton.y;
        var dl = Math.hypot(dx2, dy2) || 1;
        player.x = clamp(player.x + (dx2 / dl) * 70, player.radius, 960 - player.radius);
        player.y = clamp(player.y + (dy2 / dl) * 70, player.radius + 18, 540 - player.radius);
        player.vx = 0; player.vy = 0;
        statusText.textContent = player.name + " 动了！-1 生命，退一步";
        return;
      }
    }
  }

  movePlayer(player, dt);
}

function handleRedLightAi(player, dt, rl) {
  if (rl.phase === "red") {
    player.vx = 0;
    player.vy = 0;
    movePlayer(player, dt);
    return;
  }

  var dx = rl.plankton.x - player.x;
  var dy = rl.plankton.y - player.y;
  var d = Math.hypot(dx, dy) || 1;
  var speed = rl.phase === "turning" ? 60 : 170;
  player.vx = (dx / d) * speed;
  player.vy = (dy / d) * speed;
  movePlayer(player, dt);
}



function startLevel(levelNum) {
  if (!isLevelUnlocked(levelNum)) return;

  freeplayAdvanceControls.hidden = true;

  const config = LEVELS[levelNum - 1];

  if (multiplayer.mode === "double" && !isNetworkHost()) {
    setNetworkStatus("双人联机由房主选择关卡。");
    return;
  }

  const selected = document.querySelector("input[name='player']:checked").value;
  const duration = clamp(Number(durationInput.value) || 60, 20, 300);
  const initialHp = clamp(Number(initialHpInput.value) || 10, 1, 99);
  durationInput.value = duration;
  initialHpInput.value = initialHp;

  function doStart(powerUp) {
    const spongePlayer = createPlayer(characters.spongebob, multiplayer.mode === "double" || selected === "spongebob", initialHp);
    const patrickPlayer = createPlayer(characters.patrick, selected === "patrick" && multiplayer.mode !== "double", initialHp);
    if (multiplayer.mode === "double") {
      patrickPlayer.remoteControlled = true;
    }

    state = {
      playerChoice: selected,
      players: [spongePlayer, patrickPlayer],
      jellyfish: Array.from({ length: 7 }, spawnJellyfish),
      bullets: [],
      remaining: duration,
      duration,
      initialHp,
      currentLevel: levelNum,
      gameMode: "jellyfish",
      opponentBonusEnabled: config.opponentBonus,
      giantJellyEnabled: config.giantJelly,
      bossModeEnabled: config.bossMode,
      bossActive: false,
      bossJellies: [],
      bossSpawnTimer: 0,
      bossDefeated: 0,
      giantJelly: null,
      giantJellyAwarded: false,
      powerUp: powerUp,
      running: true,
      paused: false,
      waitingForNextLevel: false,
      winner: "",
    };

    startButton.textContent = "重新开始";
    pauseButton.textContent = "⏸";
    pauseButton.classList.remove("is-paused");
    updateLevelHud();
    statusText.textContent = `第 ${levelNum} 关 — ${config.desc}！${buildStartHint()}`;
    levelSelectOverlay.hidden = true;
    startLoop();
    sendNetworkMessage({ type: "start" });
    sendSnapshot(true);
    bgMusic.play().then(function () {
      musicPlaying = true;
      musicToggle.textContent = "🔊";
    }).catch(function () {});
  }

  if (levelNum === 1) {
    renderer.characterView = false;
    showCameraViewChoice(function () {
      showPowerUpSelect(doStart);
    });
  } else {
    renderer.characterView = false;
    showPowerUpSelect(doStart);
  }
}

function togglePause() {
  if (!state || !state.running) return;
  state.paused = !state.paused;
  if (state.paused) {
    pauseButton.classList.add("is-paused");
  } else {
    pauseButton.classList.remove("is-paused");
    statusText.textContent = "游戏继续";
  }
}

window.addEventListener("keydown", (event) => {
  if (state?.waitingForNextLevel && (event.key === " " || event.key === "Enter")) {
    event.preventDefault();
    confirmLevelComplete();
    return;
  }
  if (event.key === "p" || event.key === "P") {
    event.preventDefault();
    togglePause();
    return;
  }
  if (event.key === "k" || event.key === "K") {
    event.preventDefault();
    dragOpponentToVoid();
    return;
  }
  if (event.key === "l" || event.key === "L") {
    event.preventDefault();
    rescueFromVoid();
    return;
  }
  if (state?.paused) return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) {
    event.preventDefault();
  }
  keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
});

var mouseDragThreshold = 5;
var pointerStart = null;

renderer.canvas.addEventListener("pointerdown", (event) => {
  if (state?.waitingForNextLevel) {
    confirmLevelComplete();
    return;
  }
  mouseDown = true;
  mouseTarget = null;
  pointerStart = { clientX: event.clientX, clientY: event.clientY };
});

window.addEventListener("pointermove", (event) => {
  if (!mouseDown) return;
  if (renderer.characterView) return;
  if (!state || !state.running) return;
  if (!pointerStart) return;
  var pdx = event.clientX - pointerStart.clientX;
  var pdy = event.clientY - pointerStart.clientY;
  if (Math.abs(pdx) > mouseDragThreshold || Math.abs(pdy) > mouseDragThreshold) {
    var gamePos = renderer.screenToGame(event.clientX, event.clientY);
    if (gamePos) {
      mouseTarget = gamePos;
    }
  }
});

window.addEventListener("pointerup", () => {
  if (!mouseDown) return;

  if (!mouseTarget && !state?.waitingForNextLevel) {
    const human = state?.players.find((player) => player.controlledByHuman);
    if (human && state && state.running && human.catchCooldown <= 0) tryCatch(human);
  }

  mouseDown = false;
  mouseTarget = null;
  pointerStart = null;
});

document.querySelectorAll("[data-move]").forEach((button) => {
  const direction = button.dataset.move;
  const hold = (event) => {
    event.preventDefault();
    touchMoves.add(direction);
    button.classList.add("is-held");
    button.setPointerCapture?.(event.pointerId);
  };
  const release = (event) => {
    event.preventDefault();
    touchMoves.delete(direction);
    button.classList.remove("is-held");
  };

  button.addEventListener("pointerdown", hold);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("pointerleave", release);
});

touchCatchButton.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  if (state?.waitingForNextLevel) {
    confirmLevelComplete();
    return;
  }
  touchCatchHeld = true;
  touchCatchButton.classList.add("is-held");
  touchCatchButton.setPointerCapture?.(event.pointerId);
  const human = state?.players.find((player) => player.controlledByHuman);
  if (human && state.running && human.catchCooldown <= 0) tryCatch(human);
});

function releaseTouchCatch(event) {
  event.preventDefault();
  touchCatchHeld = false;
  touchCatchButton.classList.remove("is-held");
}

touchCatchButton.addEventListener("pointerup", releaseTouchCatch);
touchCatchButton.addEventListener("pointercancel", releaseTouchCatch);
touchCatchButton.addEventListener("pointerleave", releaseTouchCatch);

document.querySelectorAll("input[name='gameMode']").forEach((input) => {
  input.addEventListener("change", updateMultiplayerUi);
});

createRoomButton.addEventListener("click", createRoom);
joinRoomButton.addEventListener("click", joinRoom);
copyRoomButton.addEventListener("click", copyRoomCode);
readyButton.addEventListener("click", setReady);

// Look-at buttons: focus camera on specific player for 3 seconds
document.getElementById("lookAtSponge").addEventListener("click", function () {
  if (!state || !state.running || renderer.characterView) return;
  renderer.focusOnPlayer("spongebob", 3);
});

document.getElementById("lookAtPatrick").addEventListener("click", function () {
  if (!state || !state.running || renderer.characterView) return;
  renderer.focusOnPlayer("patrick", 3);
});

roomCodeInput.addEventListener("input", () => {
  roomCodeInput.value = roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
});

startButton.addEventListener("click", () => {
  multiplayer.mode = isDoubleMode() ? "double" : "single";
  if (multiplayer.mode === "double") {
    if (!isNetworkHost()) {
      setNetworkStatus("请等待房主开始游戏。");
      return;
    }
    if (!multiplayer.localReady || !multiplayer.remoteReady) {
      setNetworkStatus("需要两个玩家都点击准备后才能开始。");
      return;
    }
  }
  resetGame();
});
durationInput.addEventListener("input", () => {
  timerText.textContent = clamp(Number(durationInput.value) || 60, 20, 300);
});

initialHpInput.addEventListener("input", () => {
  const hp = clamp(Number(initialHpInput.value) || 10, 1, 99);
  if (!state) {
    spongeHp.textContent = `生命 ${hp}`;
    patrickHp.textContent = `生命 ${hp}`;
  }
});

levelSelectButton.addEventListener("click", () => {
  renderLevelCards();
  levelSelectOverlay.hidden = false;
});

closeLevelSelect.addEventListener("click", function () {
  hideFreePlayConfig();
  levelSelectOverlay.hidden = true;
});

levelSelectOverlay.addEventListener("click", function (event) {
  if (event.target === levelSelectOverlay) {
    hideFreePlayConfig();
    levelSelectOverlay.hidden = true;
  }
});

startFreePlayBtn.addEventListener("click", startFreePlay);

backToLevelCardsBtn.addEventListener("click", hideFreePlayConfig);

pauseButton.addEventListener("click", togglePause);

rulesButton.addEventListener("click", function () {
  rulesOverlay.hidden = false;
});

function dragOpponentToVoid() {
  if (!state || !state.running) return;
  var human = state.players.find(function (p) { return p.controlledByHuman; });
  var opponent = getOpponent(human);
  if (!human || !opponent || opponent.hp <= 0) return;

  opponent.voidFall = 0.01;
  opponent.vx = 0;
  opponent.vy = 0;
  opponent.catchBonusCooldown = 1.05;

  var bonusPoints = hasPowerUp("doubleScore") ? 20 : 10;
  human.score += bonusPoints;
  human.caughtFlash = 0.35;
  human.bonusFlash = 0.7;
  statusText.textContent = human.name + "把" + opponent.name + "拖入虚空，获得 " + bonusPoints + " 分";
}

function rescueFromVoid() {
  if (!state || !state.running) return;
  var human = state.players.find(function (p) { return p.controlledByHuman; });
  if (!human || human.voidFall <= 0 || human.hp <= 10) return;

  human.x = 480;
  human.y = 270;
  human.voidFall = 0;
  human.vx = 0;
  human.vy = 0;
  statusText.textContent = human.name + "从虚空中逃脱，回到初始地";
}


closeRules.addEventListener("click", function () {
  rulesOverlay.hidden = true;
});

rulesOverlay.addEventListener("click", function (event) {
  if (event.target === rulesOverlay) {
    rulesOverlay.hidden = true;
  }
});

startFreePlayAdvance.addEventListener("click", function () {
  if (state && state.waitingForNextLevel && state.advancingToFreePlay) {
    confirmLevelComplete();
  } else {
    startFreePlay();
  }
});

updateMultiplayerUi();
draw();

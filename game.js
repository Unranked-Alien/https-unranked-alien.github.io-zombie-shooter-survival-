const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const waveEl = document.getElementById("wave");
const healthEl = document.getElementById("health");
const ammoEl = document.getElementById("ammo");
const coinsEl = document.getElementById("coins");
const upgradeSummaryEl = document.getElementById("upgrade-summary");
const pauseButtonEl = document.getElementById("pause-button");
const bossHudEl = document.getElementById("boss-hud");
const bossNameEl = document.getElementById("boss-name");
const bossHealthTextEl = document.getElementById("boss-health-text");
const bossBarFillEl = document.getElementById("boss-bar-fill");
const overlayEl = document.getElementById("overlay");
const overlayTextEl = document.getElementById("overlay-text");
const restartButton = document.getElementById("restart");
const continueButton = document.getElementById("continue-button");
const bodyColorInput = document.getElementById("body-color");
const gunColorInput = document.getElementById("gun-color");
const upgradeOverlayEl = document.getElementById("upgrade-overlay");
const upgradeListEl = document.getElementById("upgrade-list");

const world = {
  width: canvas.width,
  height: canvas.height,
};

const state = {
  running: false,
  lastTime: 0,
  score: 0,
  coins: 0,
  wave: 1,
  spawnTimer: 0,
  spawnInterval: 1.2,
  spawnedThisWave: 0,
  zombiesPerWave: 6,
  mouse: { x: world.width / 2, y: world.height / 2, down: false },
  keys: new Set(),
  bullets: [],
  zombies: [],
  particles: [],
  player: null,
  pausedForUpgrade: false,
  terrain: { debris: [], stains: [] },
  activeBoss: null,
  pendingBossWave: false,
  bossWaveNumber: 0,
  upgradeLevels: {},
  medPacks: [],
  medPackTimer: 90,
  ending: null,
  paused: false,
  postWinChoice: false,
  customization: {
    bodyColor: "#58c4dd",
    gunColor: "#d8f3ff",
  },
};

function resetGame() {
  state.running = true;
  state.lastTime = 0;
  state.score = 0;
  state.coins = 0;
  state.wave = 1;
  state.spawnTimer = 0;
  state.spawnInterval = 1.2;
  state.spawnedThisWave = 0;
  state.zombiesPerWave = 6;
  state.bullets = [];
  state.zombies = [];
  state.particles = [];
  state.pausedForUpgrade = false;
  state.activeBoss = null;
  state.pendingBossWave = false;
  state.bossWaveNumber = 0;
  state.upgradeLevels = {};
  state.medPacks = [];
  state.medPackTimer = 90;
  state.ending = null;
  state.paused = false;
  state.postWinChoice = false;
  state.player = {
    x: world.width / 2,
    y: world.height / 2,
    radius: 18,
    speed: 260,
    health: 100,
    maxHealth: 100,
    fireCooldown: 0,
    fireRate: 0.16,
    bulletDamage: 1,
    bulletSpeed: 580,
    multiShot: 1,
    bulletLife: 0.9,
    bulletSize: 5,
    healOnKill: 0,
    moveWhileShooting: 1,
    armor: 0,
    magazineSize: 15,
    ammo: 15,
    reloadTime: 1.1,
    reloadTimer: 0,
    flameShotLevel: 0,
    shotCounter: 0,
  };

  state.terrain = generateTerrain();
  updateHud();
  renderUpgradeSummary();
  overlayEl.classList.add("hidden");
  overlayEl.classList.remove("fade-only");
  upgradeOverlayEl.classList.add("hidden");
  pauseButtonEl.textContent = "Pause";
  continueButton.classList.add("hidden");
}

function updateHud() {
  scoreEl.textContent = String(state.score);
  waveEl.textContent = state.pendingBossWave || state.activeBoss ? `Boss ${state.wave}` : String(state.wave);
  healthEl.textContent = String(Math.max(0, Math.ceil(state.player.health)));
  ammoEl.textContent = state.player.reloadTimer > 0
    ? "Reloading..."
    : `${state.player.ammo} / ${state.player.magazineSize}`;
  coinsEl.textContent = String(state.coins);

  if (state.activeBoss) {
    bossHudEl.classList.remove("hidden");
    bossNameEl.textContent = state.activeBoss.bossName || "Boss";
    bossHealthTextEl.textContent = `${Math.max(0, Math.ceil(state.activeBoss.health))} / ${state.activeBoss.maxHealth}`;
    bossBarFillEl.style.width = `${Math.max(0, (state.activeBoss.health / state.activeBoss.maxHealth) * 100)}%`;
  } else {
    bossHudEl.classList.add("hidden");
    bossBarFillEl.style.width = "0%";
  }
}

function syncCustomizationFromMenu() {
  state.customization.bodyColor = bodyColorInput.value;
  state.customization.gunColor = gunColorInput.value;
}

function getUpgradeDefinitions() {
  return [
    {
      id: "rapid-fire",
      title: "Rapid Fire",
      description: "Shoot faster with a shorter cooldown between shots.",
      rarity: "uncommon",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.fireRate = Math.max(0.05, state.player.fireRate - (level === 0 ? 0.025 : 0.02));
      },
    },
    {
      id: "hot-rounds",
      title: "Hot Rounds",
      description: "Bullets hit harder and drop tougher zombies faster.",
      rarity: "rare",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.bulletDamage += level === 0 ? 1 : 2;
      },
    },
    {
      id: "fleet-feet",
      title: "Fleet Feet",
      description: "Move quicker to kite the horde and escape corners.",
      rarity: "rare",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.speed += level === 0 ? 28 : 42;
      },
    },
    {
      id: "field-medic",
      title: "Field Medic",
      description: "Restore health and raise your maximum survival buffer.",
      rarity: "uncommon",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        const healthBoost = level === 0 ? 15 : 25;
        const healAmount = level === 0 ? 35 : 60;
        state.player.maxHealth += healthBoost;
        state.player.health = Math.min(state.player.maxHealth, state.player.health + healAmount);
      },
    },
    {
      id: "overdrive-ammo",
      title: "Overdrive Ammo",
      description: "Bullets fly faster and feel snappier across the arena.",
      rarity: "rare",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.bulletSpeed += level === 0 ? 90 : 140;
      },
    },
    {
      id: "split-shot",
      title: "Split Shot",
      description: "Fire a three-round spread to cover more ground.",
      rarity: "legendary",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 500;
      },
      apply(level) {
        state.player.multiShot = level === 0 ? 3 : 5;
      },
    },
    {
      id: "heavy-caliber",
      title: "Heavy Caliber",
      description: "Your bullets grow larger and clip zombies more reliably.",
      rarity: "uncommon",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.bulletSize += level === 0 ? 1.5 : 2.5;
      },
    },
    {
      id: "long-shot",
      title: "Long Shot",
      description: "Rounds stay alive longer so you can pressure lanes harder.",
      rarity: "rare",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.bulletLife += level === 0 ? 0.25 : 0.45;
      },
    },
    {
      id: "scavenger-surge",
      title: "Scavenger Surge",
      description: "Recover a little health every time you finish off a zombie.",
      rarity: "legendary",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 500;
      },
      apply(level) {
        state.player.healOnKill += level === 0 ? 2 : 4;
      },
    },
    {
      id: "plated-jacket",
      title: "Plated Jacket",
      description: "Reduce incoming contact damage from swarms and bosses.",
      rarity: "rare",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.armor += level === 0 ? 3 : 5;
      },
    },
    {
      id: "adrenaline-core",
      title: "Adrenaline Core",
      description: "Boost max health and movement speed at the same time.",
      rarity: "uncommon",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        const healthBoost = level === 0 ? 10 : 18;
        const healAmount = level === 0 ? 10 : 18;
        const speedBoost = level === 0 ? 18 : 28;
        state.player.maxHealth += healthBoost;
        state.player.health = Math.min(state.player.maxHealth, state.player.health + healAmount);
        state.player.speed += speedBoost;
      },
    },
    {
      id: "crystal-sights",
      title: "Crystal Sights",
      description: "A balanced boost to bullet speed and raw damage.",
      rarity: "uncommon",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 200;
      },
      apply(level) {
        state.player.bulletSpeed += level === 0 ? 60 : 100;
        state.player.bulletDamage += level === 0 ? 1 : 2;
      },
    },
    {
      id: "flame-shot",
      title: "Flame Shot",
      description: "Every 2 bullets ignites zombies, dealing damage each second for 2 seconds.",
      rarity: "legendary",
      maxStacks: 2,
      cost(level) {
        return level === 0 ? 75 : 500;
      },
      apply(level) {
        state.player.flameShotLevel = level === 0 ? 1 : 2;
      },
    },
  ];
}

function renderUpgradeSummary() {
  const definitions = getUpgradeDefinitions();
  const active = definitions
    .map((upgrade) => ({
      title: upgrade.title,
      level: state.upgradeLevels[upgrade.id] || 0,
    }))
    .filter((entry) => entry.level > 0);

  if (active.length === 0) {
    upgradeSummaryEl.innerHTML = '<span class="upgrade-empty">No upgrades yet.</span>';
    return;
  }

  upgradeSummaryEl.innerHTML = active
    .map((entry) => `<span class="upgrade-pill">${entry.title}${entry.level > 1 ? ` Lv.${entry.level}` : ""}</span>`)
    .join("");
}

function generateTerrain() {
  const debris = [];
  for (let i = 0; i < 42; i += 1) {
    debris.push({
      x: Math.random() * world.width,
      y: Math.random() * world.height,
      r: 18 + Math.random() * 42,
      shade: 0.05 + Math.random() * 0.08,
    });
  }

  const stains = [];
  for (let i = 0; i < 14; i += 1) {
    stains.push({
      x: Math.random() * world.width,
      y: Math.random() * world.height,
      r: 35 + Math.random() * 90,
    });
  }

  return { debris, stains };
}

function spawnMedPack() {
  const padding = 60;
  state.medPacks.push({
    x: padding + Math.random() * (world.width - padding * 2),
    y: padding + Math.random() * (world.height - padding * 2),
    radius: 14,
    healAmount: 15,
  });
}

function spawnZombie() {
  const edge = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;

  if (edge === 0) {
    x = Math.random() * world.width;
    y = -30;
  } else if (edge === 1) {
    x = world.width + 30;
    y = Math.random() * world.height;
  } else if (edge === 2) {
    x = Math.random() * world.width;
    y = world.height + 30;
  } else {
    x = -30;
    y = Math.random() * world.height;
  }

  const speed = 45 + state.wave * 8 + Math.random() * 18;
  const radius = 16 + Math.random() * 6;
  const maxHealth = 3 + Math.floor(state.wave * 0.8) + Math.floor(Math.random() * 2);
  const coinReward = Math.max(2, Math.min(5, Math.round((radius - 16) / 1.5) + 2));
  const eliteLevel = Math.max(0, coinReward - 2);

  state.zombies.push({
    x,
    y,
    radius,
    speed,
    health: maxHealth,
    maxHealth,
    coinReward,
    eliteLevel,
    hitFlash: 0,
  });
}

function isBossWave(wave) {
  return wave % 5 === 0;
}

function spawnBoss() {
  const cycle = Math.max(1, Math.floor(state.wave / 5));
  const titanBoss = state.wave >= 20;
  const preFinalBoss = state.wave === 15;
  const maxHealth = titanBoss ? 1000 : preFinalBoss ? 300 : 80 + cycle * 55;
  state.spawnedThisWave = state.zombiesPerWave;
  const boss = {
    x: world.width / 2,
    y: -80,
    radius: titanBoss ? 58 : preFinalBoss ? 46 : 36 + cycle * 4,
    speed: titanBoss ? 48 : preFinalBoss ? 44 : 38 + cycle * 5,
    health: maxHealth,
    maxHealth,
    hitFlash: 0,
    isBoss: true,
    bossName: titanBoss ? "Titan Overlord" : preFinalBoss ? "Dread Commander" : `Alpha Boss ${cycle}`,
    coinReward: titanBoss ? 100 : preFinalBoss ? 60 : 20 + cycle * 10,
    summonCooldown: titanBoss ? 1.8 : preFinalBoss ? 2.2 : Math.max(1.5, 2.8 - cycle * 0.15),
    summonRate: titanBoss ? 1.4 : preFinalBoss ? 1.9 : Math.max(1.05, 3.1 - cycle * 0.24),
  };

  state.zombies.push(boss);
  state.activeBoss = boss;
  state.pendingBossWave = false;
}

function spawnWaveIfNeeded(deltaTime) {
  const bossWaveCleared = isBossWave(state.wave) && !state.pendingBossWave && !state.activeBoss && state.zombies.length === 0;
  const regularWaveCleared = state.spawnedThisWave >= state.zombiesPerWave && state.zombies.length === 0;
  const waveCleared = bossWaveCleared || regularWaveCleared;
  if (waveCleared) {
    state.wave += 1;
    state.spawnedThisWave = 0;
    state.zombiesPerWave += isBossWave(state.wave) ? 6 : 3;
    state.spawnInterval = Math.max(0.4, state.spawnInterval - 0.08);
    state.pendingBossWave = isBossWave(state.wave);
    if (state.pendingBossWave) {
      state.bossWaveNumber += 1;
    }
    updateHud();
    showUpgradeChoices();
    return;
  }

  if (state.pendingBossWave) {
    if (!state.activeBoss) {
      spawnBoss();
      updateHud();
    }
    return;
  }

  if (state.spawnedThisWave >= state.zombiesPerWave) {
    return;
  }

  state.spawnTimer -= deltaTime;
  if (state.spawnTimer <= 0) {
    spawnZombie();
    state.spawnedThisWave += 1;
    state.spawnTimer = state.spawnInterval;
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function updatePlayer(deltaTime) {
  const player = state.player;
  let dx = 0;
  let dy = 0;

  if (state.keys.has("w")) dy -= 1;
  if (state.keys.has("s")) dy += 1;
  if (state.keys.has("a")) dx -= 1;
  if (state.keys.has("d")) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
  }

  player.x = clamp(player.x + dx * player.speed * deltaTime, player.radius, world.width - player.radius);
  player.y = clamp(player.y + dy * player.speed * deltaTime, player.radius, world.height - player.radius);

  if (player.reloadTimer > 0) {
    player.reloadTimer = Math.max(0, player.reloadTimer - deltaTime);
    if (player.reloadTimer === 0) {
      player.ammo = player.magazineSize;
    }
  }

  player.fireCooldown -= deltaTime;
  if (state.mouse.down && player.fireCooldown <= 0 && player.reloadTimer === 0 && player.ammo > 0) {
    const angle = Math.atan2(state.mouse.y - player.y, state.mouse.x - player.x);
    const spread = player.multiShot === 1
      ? [0]
      : player.multiShot === 3
        ? [-0.14, 0, 0.14]
        : [-0.22, -0.1, 0, 0.1, 0.22];
    for (const offset of spread) {
      const bulletAngle = angle + offset;
      state.bullets.push({
        x: player.x + Math.cos(bulletAngle) * 24,
        y: player.y + Math.sin(bulletAngle) * 24,
        vx: Math.cos(bulletAngle) * player.bulletSpeed,
        vy: Math.sin(bulletAngle) * player.bulletSpeed,
        radius: player.bulletSize,
        life: player.bulletLife,
        damage: player.bulletDamage,
        inflictsBurn: player.flameShotLevel > 0 && (player.shotCounter + 1) % 2 === 0,
      });
    }
    player.shotCounter += 1;
    player.ammo -= 1;
    player.fireCooldown = player.fireRate;
    if (player.ammo === 0) {
      startReload();
    }
  }
}

function startReload() {
  const player = state.player;
  if (player.reloadTimer > 0 || player.ammo === player.magazineSize) {
    return;
  }
  player.reloadTimer = player.reloadTime;
}

function updateBullets(deltaTime) {
  state.bullets = state.bullets.filter((bullet) => {
    bullet.x += bullet.vx * deltaTime;
    bullet.y += bullet.vy * deltaTime;
    bullet.life -= deltaTime;
    return bullet.life > 0 &&
      bullet.x > -20 &&
      bullet.x < world.width + 20 &&
      bullet.y > -20 &&
      bullet.y < world.height + 20;
  });
}

function updateMedPacks(deltaTime) {
  state.medPackTimer -= deltaTime;
  if (state.medPackTimer <= 0) {
    spawnMedPack();
    state.medPackTimer = 90;
  }

  const player = state.player;
  state.medPacks = state.medPacks.filter((medPack) => {
    const distance = Math.hypot(player.x - medPack.x, player.y - medPack.y);
    if (distance < player.radius + medPack.radius) {
      player.health = Math.min(player.maxHealth, player.health + medPack.healAmount);
      updateHud();
      burstParticles(medPack.x, medPack.y, "#c8ffd1", 14);
      return false;
    }
    return true;
  });
}

function burstParticles(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 100;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.35,
      color,
    });
  }
}

function triggerFinalBossEnding(x, y) {
  state.running = false;
  state.pausedForUpgrade = false;
  state.activeBoss = null;
  state.ending = {
    timer: 3.2,
    x,
    y,
  };

  burstParticles(x, y, "#ffcf66", 70);
  burstParticles(x, y, "#ff6b3d", 70);
  burstParticles(x, y, "#fff1b8", 36);

  overlayEl.classList.remove("hidden");
  overlayEl.classList.add("fade-only");
  overlayEl.style.background = "rgba(255, 245, 220, 0)";
}

function finishEndingToStartScreen() {
  state.ending = null;
  state.postWinChoice = true;
  overlayEl.classList.remove("fade-only");
  overlayEl.style.background = "";
  overlayTextEl.textContent = `You beat the game with ${state.score} points. Keep going if you want an endless run, or return to the start menu.`;
  restartButton.textContent = "Return To Start Menu";
  continueButton.classList.remove("hidden");
  overlayEl.classList.remove("hidden");
  pauseButtonEl.textContent = "Pause";
}

function togglePause() {
  if (!state.running || state.pausedForUpgrade || state.ending || state.postWinChoice) {
    return;
  }

  state.paused = !state.paused;
  pauseButtonEl.textContent = state.paused ? "Resume" : "Pause";

  if (state.paused) {
    overlayTextEl.textContent = "Game paused.";
    restartButton.textContent = "Resume";
    continueButton.classList.add("hidden");
    overlayEl.classList.remove("hidden");
  } else {
    restartButton.textContent = "Start Game";
    overlayEl.classList.add("hidden");
  }
}

function continueAfterWin() {
  state.postWinChoice = false;
  state.running = true;
  state.pendingBossWave = false;
  overlayEl.classList.add("hidden");
  continueButton.classList.add("hidden");
  restartButton.textContent = "Start Game";
}

function updateZombies(deltaTime) {
  const player = state.player;

  for (const zombie of state.zombies) {
    const angle = Math.atan2(player.y - zombie.y, player.x - zombie.x);
    zombie.x += Math.cos(angle) * zombie.speed * deltaTime;
    zombie.y += Math.sin(angle) * zombie.speed * deltaTime;
    zombie.hitFlash = Math.max(0, zombie.hitFlash - deltaTime * 4);

    if (zombie.isBoss) {
      zombie.summonCooldown -= deltaTime;
      if (zombie.summonCooldown <= 0) {
        const summons = zombie.maxHealth >= 1000
          ? 10 + state.bossWaveNumber
          : zombie.maxHealth >= 300
            ? 7 + state.bossWaveNumber
          : 6 + Math.min(8, state.bossWaveNumber * 2);
        for (let i = 0; i < summons; i += 1) {
          spawnZombie();
        }
        zombie.summonCooldown = zombie.summonRate;
      }
    }

    const distanceToPlayer = Math.hypot(player.x - zombie.x, player.y - zombie.y);
    if (distanceToPlayer < zombie.radius + player.radius) {
      const incomingDamage = zombie.isBoss
        ? (zombie.maxHealth >= 1000 ? 52 : zombie.maxHealth >= 300 ? 28 : 34 + state.bossWaveNumber * 4)
        : 22;
      player.health -= Math.max(6, incomingDamage - player.armor) * deltaTime;
    }

    if (zombie.burnTimeLeft > 0) {
      zombie.burnTimeLeft = Math.max(0, zombie.burnTimeLeft - deltaTime);
      zombie.burnTickTimer -= deltaTime;
      if (zombie.burnTickTimer <= 0) {
        zombie.health -= zombie.burnDamage;
        zombie.burnTickTimer = 1;
        burstParticles(zombie.x, zombie.y, "#ff8a3d", 5);
      }
    }
  }

  for (const bullet of state.bullets) {
    for (const zombie of state.zombies) {
      const distance = Math.hypot(bullet.x - zombie.x, bullet.y - zombie.y);
      if (distance < bullet.radius + zombie.radius && bullet.life > 0) {
        bullet.life = 0;
        zombie.health -= bullet.damage;
        zombie.hitFlash = 1;
        burstParticles(bullet.x, bullet.y, "#ffcf99", 5);

        if (bullet.inflictsBurn) {
          zombie.burnTimeLeft = 2;
          zombie.burnTickTimer = 1;
          zombie.burnDamage = state.player.flameShotLevel;
        }

        if (zombie.health <= 0) {
          zombie.dead = true;
          state.score += zombie.isBoss ? 200 : 10;
          state.coins += zombie.coinReward ?? 2;
          if (state.player.healOnKill > 0) {
            state.player.health = Math.min(
              state.player.maxHealth,
              state.player.health + state.player.healOnKill,
            );
          }
          if (zombie.isBoss) {
            state.activeBoss = null;
            if (zombie.maxHealth >= 1000) {
              triggerFinalBossEnding(zombie.x, zombie.y);
            }
          }
          burstParticles(zombie.x, zombie.y, "#9ce05a", 12);
        }

        updateHud();
        break;
      }
    }
  }

  state.zombies = state.zombies.filter((zombie) => !zombie.dead);
  updateHud();
}

function updateParticles(deltaTime) {
  state.particles = state.particles.filter((particle) => {
    particle.x += particle.vx * deltaTime;
    particle.y += particle.vy * deltaTime;
    particle.life -= deltaTime;
    return particle.life > 0;
  });
}

function updateEnding(deltaTime) {
  if (!state.ending) {
    return;
  }

  state.ending.timer -= deltaTime;
  const progress = 1 - Math.max(0, state.ending.timer / 3.2);
  overlayEl.style.background = `rgba(255, 245, 220, ${Math.min(0.95, progress)})`;

  if (Math.floor(state.ending.timer * 10) % 2 === 0) {
    burstParticles(
      state.ending.x + (Math.random() - 0.5) * 40,
      state.ending.y + (Math.random() - 0.5) * 40,
      Math.random() > 0.5 ? "#ff8b3d" : "#ffe58a",
      6,
    );
  }

  if (state.ending.timer <= 0) {
    finishEndingToStartScreen();
  }
}

function drawArena() {
  ctx.clearRect(0, 0, world.width, world.height);

  const background = ctx.createLinearGradient(0, 0, 0, world.height);
  background.addColorStop(0, "#25372b");
  background.addColorStop(1, "#18241b");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, world.width, world.height);

  const tileSize = 48;
  for (let x = 0; x < world.width; x += tileSize) {
    for (let y = 0; y < world.height; y += tileSize) {
      const shade = (x / tileSize + y / tileSize) % 2 === 0 ? "#2a3d2f" : "#314735";
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, tileSize, tileSize);

      ctx.strokeStyle = "rgba(10, 18, 12, 0.3)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, tileSize, tileSize);

      ctx.fillStyle = "rgba(90, 133, 82, 0.16)";
      ctx.beginPath();
      ctx.arc(x + 12, y + 14, 8, 0, Math.PI * 2);
      ctx.arc(x + 34, y + 29, 11, 0, Math.PI * 2);
      ctx.arc(x + 23, y + 37, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const patch of state.terrain.debris) {
    ctx.fillStyle = `rgba(180, 220, 160, ${patch.shade})`;
    ctx.beginPath();
    ctx.arc(patch.x, patch.y, patch.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const stain of state.terrain.stains) {
    const moss = ctx.createRadialGradient(stain.x, stain.y, 0, stain.x, stain.y, stain.r);
    moss.addColorStop(0, "rgba(98, 145, 74, 0.26)");
    moss.addColorStop(1, "rgba(98, 145, 74, 0)");
    ctx.fillStyle = moss;
    ctx.beginPath();
    ctx.arc(stain.x, stain.y, stain.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(20, 26, 18, 0.22)";
  ctx.fillRect(140, 70, 160, 20);
  ctx.fillRect(650, 140, 180, 22);
  ctx.fillRect(420, 380, 210, 18);
}

function drawPlayer() {
  const player = state.player;
  const angle = Math.atan2(state.mouse.y - player.y, state.mouse.x - player.x);

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(angle);

  ctx.fillStyle = state.customization.bodyColor;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.beginPath();
  ctx.arc(-6, -8, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = state.customization.gunColor;
  ctx.fillRect(0, -5, 28, 10);
  ctx.restore();
}

function drawBullets() {
  ctx.fillStyle = "#ffd166";
  for (const bullet of state.bullets) {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMedPacks() {
  for (const medPack of state.medPacks) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    ctx.beginPath();
    ctx.ellipse(medPack.x, medPack.y + 16, medPack.radius, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e8f7ea";
    ctx.beginPath();
    ctx.roundRect(medPack.x - 12, medPack.y - 10, 24, 20, 6);
    ctx.fill();

    ctx.strokeStyle = "#86c995";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#46a45a";
    ctx.fillRect(medPack.x - 3, medPack.y - 7, 6, 14);
    ctx.fillRect(medPack.x - 7, medPack.y - 3, 14, 6);
  }
}

function drawZombies() {
  for (const zombie of state.zombies) {
    let bodyColor = "#77dd55";
    if (zombie.eliteLevel >= 3) {
      bodyColor = "#d7b84a";
    } else if (zombie.eliteLevel >= 2) {
      bodyColor = "#d68a3d";
    } else if (zombie.eliteLevel >= 1) {
      bodyColor = "#97db63";
    }

    const fillColor = zombie.hitFlash > 0 ? "#f5f7fa" : zombie.isBoss ? "#a83f46" : bodyColor;
    const zombieGradient = ctx.createRadialGradient(
      zombie.x - zombie.radius * 0.35,
      zombie.y - zombie.radius * 0.45,
      3,
      zombie.x,
      zombie.y,
      zombie.radius + 6,
    );
    zombieGradient.addColorStop(0, zombie.isBoss ? "#d78383" : "#c6f48a");
    zombieGradient.addColorStop(0.55, fillColor);
    zombieGradient.addColorStop(1, zombie.isBoss ? "#5f2020" : "#355f22");
    ctx.fillStyle = zombieGradient;
    ctx.beginPath();
    ctx.arc(zombie.x, zombie.y, zombie.radius, 0, Math.PI * 2);
    ctx.fill();

    if (zombie.burnTimeLeft > 0) {
      const flameGlow = ctx.createRadialGradient(
        zombie.x,
        zombie.y,
        zombie.radius * 0.35,
        zombie.x,
        zombie.y,
        zombie.radius + 14,
      );
      flameGlow.addColorStop(0, "rgba(255, 238, 140, 0.1)");
      flameGlow.addColorStop(0.45, "rgba(255, 138, 61, 0.28)");
      flameGlow.addColorStop(1, "rgba(255, 72, 0, 0)");
      ctx.fillStyle = flameGlow;
      ctx.beginPath();
      ctx.arc(zombie.x, zombie.y, zombie.radius + 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 150, 63, 0.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(zombie.x, zombie.y, zombie.radius + 4, 0, Math.PI * 2);
      ctx.stroke();

      const flameCount = zombie.isBoss ? 5 : 3;
      for (let i = 0; i < flameCount; i += 1) {
        const offset = (i / flameCount) * Math.PI * 2 + performance.now() / 260;
        const flameX = zombie.x + Math.cos(offset) * (zombie.radius * 0.55);
        const flameY = zombie.y - zombie.radius * 0.45 + Math.sin(offset) * 4;

        ctx.fillStyle = "rgba(255, 110, 38, 0.92)";
        ctx.beginPath();
        ctx.ellipse(flameX, flameY, 5, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 210, 90, 0.95)";
        ctx.beginPath();
        ctx.ellipse(flameX, flameY - 1, 2.5, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = zombie.isBoss ? "rgba(255, 201, 201, 0.25)" : "rgba(226, 255, 214, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(zombie.x, zombie.y, zombie.radius - 1, 0, Math.PI * 2);
    ctx.stroke();

    if (!zombie.isBoss && zombie.eliteLevel > 0) {
      ctx.strokeStyle = zombie.eliteLevel >= 3 ? "#fff0a6" : zombie.eliteLevel >= 2 ? "#ffd08a" : "#d6ffb7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(zombie.x, zombie.y, zombie.radius + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = zombie.isBoss ? "#2c0d10" : "#163112";
    ctx.beginPath();
    ctx.arc(zombie.x - (zombie.isBoss ? 9 : 5), zombie.y - 3, zombie.isBoss ? 4.2 : 2.8, 0, Math.PI * 2);
    ctx.arc(zombie.x + (zombie.isBoss ? 9 : 5), zombie.y - 3, zombie.isBoss ? 4.2 : 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = zombie.isBoss ? "#ff9e9e" : "#ff6f6f";
    ctx.beginPath();
    ctx.arc(zombie.x - (zombie.isBoss ? 9 : 5), zombie.y - 3, zombie.isBoss ? 1.8 : 1.2, 0, Math.PI * 2);
    ctx.arc(zombie.x + (zombie.isBoss ? 9 : 5), zombie.y - 3, zombie.isBoss ? 1.8 : 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = zombie.isBoss ? "#ffd1d1" : "#d7ffd1";
    ctx.lineWidth = zombie.isBoss ? 2 : 1.5;
    ctx.beginPath();
    ctx.arc(zombie.x, zombie.y + 6, zombie.isBoss ? 10 : 6.5, 0.2, Math.PI - 0.2);
    ctx.stroke();

    ctx.strokeStyle = zombie.isBoss ? "rgba(90, 20, 20, 0.65)" : "rgba(22, 49, 18, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(zombie.x - zombie.radius * 0.55, zombie.y + zombie.radius * 0.15);
    ctx.lineTo(zombie.x + zombie.radius * 0.55, zombie.y + zombie.radius * 0.15);
    ctx.stroke();

    const barWidth = zombie.radius * (zombie.isBoss ? 2.9 : 2.2);
    const barHeight = zombie.isBoss ? 10 : 6;
    const barX = zombie.x - barWidth / 2;
    const barY = zombie.y - zombie.radius - (zombie.isBoss ? 20 : 14);
    const healthRatio = Math.max(0, zombie.health / zombie.maxHealth);

    ctx.fillStyle = "rgba(18, 24, 16, 0.9)";
    ctx.fillRect(barX, barY, barWidth, barHeight);
    ctx.fillStyle = zombie.isBoss ? "#ff7e7e" : "#ca4f4f";
    ctx.fillRect(barX + 1, barY + 1, (barWidth - 2) * healthRatio, barHeight - 2);

    if (zombie.isBoss) {
      ctx.fillStyle = "#fff0de";
      ctx.font = "bold 12px Trebuchet MS";
      ctx.textAlign = "center";
      ctx.fillText("BOSS", zombie.x, barY - 6);
    } else if (zombie.eliteLevel > 0) {
      ctx.fillStyle = zombie.eliteLevel >= 3 ? "#fff2ae" : zombie.eliteLevel >= 2 ? "#ffd09d" : "#dbffc8";
      ctx.font = "bold 11px Trebuchet MS";
      ctx.textAlign = "center";
      ctx.fillText(`ELITE +${zombie.coinReward}`, zombie.x, barY - 5);
    }
  }
}

function drawParticles() {
  for (const particle of state.particles) {
    ctx.globalAlpha = particle.life;
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function gameOver() {
  state.running = false;
  state.pausedForUpgrade = false;
  upgradeOverlayEl.classList.add("hidden");
  overlayTextEl.textContent = `You survived to wave ${state.wave} with ${state.score} points.`;
  restartButton.textContent = "Play Again";
  overlayEl.classList.remove("hidden");
}

function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function showUpgradeChoices() {
  state.pausedForUpgrade = true;
  upgradeListEl.innerHTML = "";

  const availableUpgrades = getUpgradeDefinitions().filter((upgrade) => {
    const currentLevel = state.upgradeLevels[upgrade.id] || 0;
    return currentLevel < upgrade.maxStacks;
  });
  const choices = shuffle(availableUpgrades).slice(0, Math.min(3, availableUpgrades.length));
  for (const choice of choices) {
    const currentLevel = state.upgradeLevels[choice.id] || 0;
    const upgradeCost = choice.cost(currentLevel);
    const button = document.createElement("button");
    button.className = `upgrade-option${choice.rarity ? ` ${choice.rarity}` : ""}`;
    button.disabled = state.coins < upgradeCost;
    const nextLevel = currentLevel + 1;
    const rarityLabel = choice.rarity
      ? `<span class="upgrade-rarity ${choice.rarity}">${choice.rarity}</span>`
      : "";
    button.innerHTML = `${rarityLabel}<strong>${choice.title} ${nextLevel > 1 ? `Lv.${nextLevel}` : ""} - ${upgradeCost} coins</strong><span>${choice.description}</span>`;
    button.addEventListener("click", () => {
      if (state.coins < upgradeCost) {
        return;
      }
      state.coins -= upgradeCost;
      choice.apply(currentLevel);
      state.upgradeLevels[choice.id] = nextLevel;
      state.pausedForUpgrade = false;
      upgradeOverlayEl.classList.add("hidden");
      updateHud();
      renderUpgradeSummary();
    });
    upgradeListEl.appendChild(button);
  }

  if (choices.length === 0) {
    const note = document.createElement("div");
    note.className = "upgrade-option";
    note.innerHTML = "<strong>Fully Loaded</strong><span>You have already claimed every upgrade in the pool.</span>";
    upgradeListEl.appendChild(note);
  } else if (!choices.some((choice) => state.coins >= choice.cost(state.upgradeLevels[choice.id] || 0))) {
    const note = document.createElement("div");
    note.className = "upgrade-option";
    note.innerHTML = `<strong>Need More Coins</strong><span>You have ${state.coins} coins. Save up for one of the upgrade costs shown above.</span>`;
    upgradeListEl.appendChild(note);
  }

  const skipButton = document.createElement("button");
  skipButton.className = "upgrade-option";
  skipButton.innerHTML = "<strong>Skip Upgrade</strong><span>Head into the next wave and save your coins for a stronger pickup.</span>";
  skipButton.addEventListener("click", () => {
    state.pausedForUpgrade = false;
    upgradeOverlayEl.classList.add("hidden");
    updateHud();
  });
  upgradeListEl.appendChild(skipButton);

  const upgradeMessage = state.pendingBossWave
    ? `Boss wave ${state.wave} is coming. Pick one upgrade before the horde leader arrives with backup.`
    : "New wave incoming. Take one boost before the horde reaches you.";
  upgradeOverlayEl.querySelector("p").textContent = upgradeMessage;
  upgradeOverlayEl.classList.remove("hidden");
}

function tick(timestamp) {
  if (!state.running) {
    drawArena();
    drawBullets();
    drawMedPacks();
    if (state.player) {
      drawPlayer();
    }
    drawZombies();
    drawParticles();
    updateEnding(1 / 60);
    requestAnimationFrame(tick);
    return;
  }

  if (!state.lastTime) {
    state.lastTime = timestamp;
  }

  const deltaTime = Math.min(0.033, (timestamp - state.lastTime) / 1000);
  state.lastTime = timestamp;

  if (state.pausedForUpgrade) {
    drawArena();
    drawBullets();
    drawMedPacks();
    drawPlayer();
    drawZombies();
    drawParticles();
    requestAnimationFrame(tick);
    return;
  }

  if (state.paused) {
    drawArena();
    drawBullets();
    drawMedPacks();
    drawPlayer();
    drawZombies();
    drawParticles();
    requestAnimationFrame(tick);
    return;
  }

  updatePlayer(deltaTime);
  updateBullets(deltaTime);
  updateMedPacks(deltaTime);
  spawnWaveIfNeeded(deltaTime);
  updateZombies(deltaTime);
  updateParticles(deltaTime);
  updateHud();

  drawArena();
  drawBullets();
  drawMedPacks();
  drawPlayer();
  drawZombies();
  drawParticles();

  if (state.player.health <= 0) {
    gameOver();
  }

  requestAnimationFrame(tick);
}

canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = world.width / rect.width;
  const scaleY = world.height / rect.height;

  state.mouse.x = (event.clientX - rect.left) * scaleX;
  state.mouse.y = (event.clientY - rect.top) * scaleY;
});

canvas.addEventListener("mousedown", () => {
  state.mouse.down = true;
});

window.addEventListener("mouseup", () => {
  state.mouse.down = false;
});

window.addEventListener("keydown", (event) => {
  state.keys.add(event.key.toLowerCase());
  if (event.key.toLowerCase() === "r" && state.running && !state.pausedForUpgrade) {
    startReload();
  }
  if (event.key.toLowerCase() === "p") {
    togglePause();
  }
});

window.addEventListener("keyup", (event) => {
  state.keys.delete(event.key.toLowerCase());
});

restartButton.addEventListener("click", () => {
  syncCustomizationFromMenu();
  if (state.postWinChoice) {
    resetGame();
    return;
  }
  if (state.paused) {
    togglePause();
    return;
  }
  resetGame();
});
pauseButtonEl.addEventListener("click", togglePause);
continueButton.addEventListener("click", continueAfterWin);
bodyColorInput.addEventListener("input", syncCustomizationFromMenu);
gunColorInput.addEventListener("input", syncCustomizationFromMenu);

overlayEl.classList.remove("hidden");
requestAnimationFrame(tick);

import { parseFunc } from '../core/func-parser.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const bool = (value, fallback = true) => typeof value === 'boolean' ? value : fallback;

function getFile(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const child of root.children || []) {
    const found = child.type === 'folder' ? getFile(child, id) : child.id === id ? child : null;
    if (found) return found;
  }
  return null;
}

function readInstanceFunctions(project, instance) {
  const parsed = [];
  for (const association of instance.functions || []) {
    if (association.enabled === false) continue;
    const file = getFile(project.files, association.fileId);
    if (!file || file.type !== 'file' || (file.extension || file.name.split('.').pop()).toLowerCase() !== 'func') continue;
    const result = parseFunc(file.content || '');
    parsed.push(result);
  }
  return parsed;
}

function imageFor(model, imageCache) {
  if (!model?.imageDataUrl) return null;
  let image = imageCache.get(model.id);
  if (!image) {
    image = new Image();
    image.onload = () => {};
    image.src = model.imageDataUrl;
    imageCache.set(model.id, image);
  }
  return image.complete && image.naturalWidth ? image : null;
}

function solidSettings(entity, kind) {
  if (kind === 'enemy') {
    const collision = entity.configs.enemy?.collision || {};
    return { enabled: bool(collision.enabled, true), type: collision.type || 'solid', sides: { top: true, bottom: true, left: true, right: true }, collisionWith: { player: true, enemy: true } };
  }
  if (kind === 'player') {
    const collision = entity.configs.player?.collision || {};
    return { enabled: bool(collision.enabled, true), type: collision.type || 'solid', sides: { top: true, bottom: true, left: true, right: true }, collisionWith: { player: true, enemy: true } };
  }
  const collision = entity.configs.objectCollision?.collision || {};
  return {
    enabled: bool(collision.enabled, false),
    type: collision.type || 'solid',
    sides: { top: true, bottom: true, left: true, right: true, ...(collision.sides || {}) },
    collisionWith: { player: true, enemy: true, ...(collision.collisionWith || {}) }
  };
}

export function createGameRuntime({ project, canvas, lifeElement, lifeTextElement, onPopup = () => {} }) {
  if (!project?.scene?.instances?.length) throw new Error('A cena está vazia. Adicione objetos antes de executar o jogo.');
  const imageCache = new Map();
  const entities = project.scene.instances.map(instance => {
    const model = project.models.find(item => item.id === instance.modelId);
    const functions = readInstanceFunctions(project, instance);
    const entity = {
      ...structuredClone(instance), model, functions, configs: {},
      initialX: instance.x, initialY: instance.y, vx: 0, vy: 0,
      onGround: false, patrolDirection: 1, enemyState: 'patrol', nextDamageAt: 0
    };
    for (const fn of functions) entity.configs[fn.name] = fn.config;
    return entity;
  });

  let player = entities.find(item => item.configs.player) || entities.find(item => item.category === 'Player');
  if (!player) throw new Error('Nenhum Player encontrado. Defina a categoria de um objeto como Player e associe Player.func.');
  const playerConfig = player.configs.player || {};
  const playerMovement = playerConfig.movement || {};
  const playerLife = playerConfig.life || {};
  const playerCollision = solidSettings(player, 'player');
  const maxLife = Math.max(1, Number(playerLife.maxLife) || 100);
  const initialLifeValue = Number(playerLife.initialLife ?? playerLife.currentLife ?? maxLife);
  let currentLife = clamp(Number.isFinite(initialLifeValue) ? initialLifeValue : maxLife, 0, maxLife);
  const speed = Math.max(0, Number(playerMovement.speed ?? 5));
  const jump = Math.max(0, Number(playerMovement.jump ?? 12));
  const gravity = Math.max(0, Number(playerMovement.gravity ?? 0.6));
  const controls = playerConfig.controls || { left: 'A', right: 'D', jump: 'Backspace' };
  const controlCode = value => {
    const text = String(value || '').toLowerCase();
    if (text === 'backspace') return 'Backspace';
    if (text.length === 1 && /[a-z]/.test(text)) return `Key${text.toUpperCase()}`;
    return String(value || '');
  };
  const leftCode = controlCode(controls.left || 'A');
  const rightCode = controlCode(controls.right || 'D');
  const jumpCode = controlCode(controls.jump || 'Backspace');
  const enemies = entities.filter(item => item.configs.enemy);
  const obstacles = entities.filter(item => item.configs.objectCollision);
  const finishObjects = entities.filter(item => item.configs.finishGame && item.configs.finishGame.trigger?.event === 'player_collision' && item.configs.finishGame.action?.type === 'show_popup');
  const background = project.settings.background || { type: 'color', color: '#182332', fit: 'cover' };
  const worldWidth = Math.max(1, Number(project.settings.mapWidth) || 2400);
  const worldHeight = Math.max(1, Number(project.settings.mapHeight) || 640);
  const gridSize = Math.max(1, Number(project.settings.gridSize) || 32);
  const ctx = canvas.getContext('2d');
  const keys = new Set();
  let running = false;
  let rafId = 0;
  let previousTime = 0;
  let cssWidth = 1, cssHeight = 1, dpr = 1;
  let cameraX = 0, cameraY = 0;
  let popupShown = false;
  let playerFlashUntil = 0;
  let lastDamageAt = -Infinity;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    cssWidth = Math.max(1, rect.width);
    cssHeight = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    draw();
  }

  function setLife() {
    const percentage = clamp(currentLife / maxLife * 100, 0, 100);
    if (lifeElement) lifeElement.style.width = `${percentage}%`;
    if (lifeTextElement) lifeTextElement.textContent = `${Math.ceil(currentLife)} / ${maxLife}`;
  }

  function collisionTargets(kind) {
    return obstacles.filter(target => {
      const rules = solidSettings(target, 'object');
      if (!rules.enabled || rules.type !== 'solid') return false;
      if (kind === 'player' && !bool(rules.collisionWith.player, true)) return false;
      if (kind === 'enemy' && !bool(rules.collisionWith.enemy, true)) return false;
      return true;
    });
  }

  function moveWithCollisions(entity, dx, dy, kind) {
    const targets = collisionTargets(kind);
    const subjectCollisionEnabled = kind === 'player' ? playerCollision.enabled : bool(entity.configs.enemy?.collision?.enabled, true);
    if (!subjectCollisionEnabled) {
      entity.x = clamp(entity.x + dx, 0, worldWidth - entity.width);
      entity.y = clamp(entity.y + dy, 0, worldHeight - entity.height);
      entity.onGround = false;
      return;
    }
    const previousX = entity.x;
    entity.x = clamp(entity.x + dx, 0, worldWidth - entity.width);
    for (const target of targets) {
      if (!overlaps(entity, target)) continue;
      const sides = solidSettings(target, 'object').sides;
      if (dx > 0 && sides.left) entity.x = target.x - entity.width;
      else if (dx < 0 && sides.right) entity.x = target.x + target.width;
    }
    if (entity.x !== previousX + dx) entity.vx = 0;

    const previousY = entity.y;
    entity.y = clamp(entity.y + dy, 0, worldHeight - entity.height);
    entity.onGround = false;
    for (const target of targets) {
      if (!overlaps(entity, target)) continue;
      const sides = solidSettings(target, 'object').sides;
      if (dy > 0 && sides.top) {
        entity.y = target.y - entity.height;
        entity.vy = 0;
        entity.onGround = true;
      } else if (dy < 0 && sides.bottom) {
        entity.y = target.y + target.height;
        entity.vy = 0;
      }
    }
    if (entity.y === worldHeight - entity.height && dy >= 0) {
      entity.vy = 0;
      entity.onGround = true;
    }
    if (entity.y !== previousY + dy && dy < 0) entity.vy = 0;
  }

  function updatePlayer(frameScale, now) {
    const direction = (keys.has(rightCode) ? 1 : 0) - (keys.has(leftCode) ? 1 : 0);
    player.vx = direction * speed;
    player.vy += gravity * frameScale;
    moveWithCollisions(player, player.vx * frameScale, player.vy * frameScale, 'player');

    if (player.x <= 0) player.x = 0;
    if (player.x + player.width >= worldWidth) player.x = worldWidth - player.width;
    if (player.y <= 0 && player.vy < 0) player.vy = 0;

    for (const enemy of enemies) {
      if (!bool(enemy.configs.enemy?.collision?.enabled, true) || !overlaps(player, enemy)) continue;
      const damage = Math.max(0, Number(enemy.configs.enemy?.damage?.value) || 0);
      if (damage > 0 && now - lastDamageAt > 850) {
        currentLife = clamp(currentLife - damage, 0, maxLife);
        lastDamageAt = now;
        playerFlashUntil = now + 350;
        setLife();
        if (currentLife <= 0 && !popupShown) {
          popupShown = true;
          onPopup({ type: 'defeat', title: 'Fim de jogo', message: 'Sua vida chegou a zero.' });
        }
      }
    }

    if (!popupShown) {
      for (const item of finishObjects) {
        if (!overlaps(player, item)) continue;
        const popup = item.configs.finishGame?.popup || {};
        popupShown = true;
        onPopup({ type: 'victory', title: popup.title || 'Você venceu!', message: popup.message || 'Parabéns! Você concluiu a fase.' });
        break;
      }
    }
  }

  function updateEnemies(frameScale) {
    for (const enemy of enemies) {
      const config = enemy.configs.enemy || {};
      const movement = config.movement || {};
      const behavior = config.behavior || {};
      const patrol = behavior.patrol || {};
      const chase = behavior.chase || {};
      const enemySpeed = Math.max(0, Number(movement.speed ?? 2));
      const detectDistance = Math.max(0, Number(config.detection?.distance ?? 3)) * gridSize;
      const abandonDistance = Math.max(detectDistance, Number(config.abandonment?.distance ?? 7) * gridSize);
      const playerDistance = Math.abs((player.x + player.width / 2) - (enemy.x + enemy.width / 2));
      const anchorX = enemy.initialX;
      const leftLimit = Math.max(0, anchorX - Math.max(0, Number(patrol.leftBlocks ?? 3)) * gridSize);
      const rightLimit = Math.min(worldWidth - enemy.width, anchorX + Math.max(0, Number(patrol.rightBlocks ?? 3)) * gridSize);
      const patrolEnabled = bool(patrol.enabled, true);
      const chaseEnabled = bool(chase.enabled, true);

      if (enemy.enemyState === 'patrol' && chaseEnabled && playerDistance <= detectDistance) enemy.enemyState = 'chase';
      if (enemy.enemyState === 'chase' && playerDistance > abandonDistance) enemy.enemyState = bool(behavior.returnToPatrol, true) ? 'return' : 'patrol';

      let direction = enemy.patrolDirection;
      if (enemy.enemyState === 'chase') direction = Math.sign((player.x + player.width / 2) - (enemy.x + enemy.width / 2));
      else if (enemy.enemyState === 'return') {
        direction = Math.sign(anchorX - enemy.x);
        if (Math.abs(anchorX - enemy.x) < Math.max(2, enemySpeed * frameScale + 1)) {
          enemy.x = anchorX;
          enemy.enemyState = 'patrol';
          direction = enemy.patrolDirection;
        }
      } else if (patrolEnabled) {
        if (enemy.x <= leftLimit) enemy.patrolDirection = 1;
        if (enemy.x >= rightLimit) enemy.patrolDirection = -1;
        direction = enemy.patrolDirection;
      } else direction = 0;

      enemy.vx = direction * enemySpeed;
      const beforeX = enemy.x;
      moveWithCollisions(enemy, enemy.vx * frameScale, 0, 'enemy');
      if (Math.abs(enemy.x - beforeX) < 0.01 && enemySpeed > 0 && enemy.enemyState === 'patrol') enemy.patrolDirection *= -1;
      if (enemy.enemyState === 'patrol' && (enemy.x <= leftLimit || enemy.x >= rightLimit)) enemy.patrolDirection *= -1;
    }
  }

  function drawBackground() {
    const color = /^#[0-9a-f]{6}$/i.test(background.color || '') ? background.color : '#182332';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, worldWidth, worldHeight);
    if (background.type !== 'model' || !background.modelId) return;
    const model = project.models.find(item => item.id === background.modelId);
    const image = imageFor(model, imageCache);
    if (!image) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, worldWidth, worldHeight); ctx.clip();
    ctx.imageSmoothingEnabled = false;
    if (background.fit === 'tile') {
      const pattern = ctx.createPattern(image, 'repeat');
      if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(0, 0, worldWidth, worldHeight); }
    } else {
      const sx = worldWidth / image.naturalWidth;
      const sy = worldHeight / image.naturalHeight;
      const scale = background.fit === 'contain' ? Math.min(sx, sy) : Math.max(sx, sy);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      ctx.drawImage(image, (worldWidth - width) / 2, (worldHeight - height) / 2, width, height);
    }
    ctx.restore();
  }

  function draw() {
    if (!cssWidth || !cssHeight) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b1018'; ctx.fillRect(0, 0, cssWidth, cssHeight);
    cameraX = worldWidth <= cssWidth ? (worldWidth - cssWidth) / 2 : clamp(player.x + player.width / 2 - cssWidth / 2, 0, worldWidth - cssWidth);
    cameraY = worldHeight <= cssHeight ? (worldHeight - cssHeight) / 2 : clamp(player.y + player.height / 2 - cssHeight / 2, 0, worldHeight - cssHeight);
    ctx.save();
    ctx.translate(-cameraX, -cameraY);
    drawBackground();
    for (const entity of entities) {
      if (entity.model?.visible === false) continue;
      const image = imageFor(entity.model, imageCache);
      const isPlayer = entity === player;
      if (isPlayer && performance.now() < playerFlashUntil && Math.floor(performance.now() / 70) % 2) continue;
      ctx.save();
      ctx.translate(entity.x + entity.width / 2, entity.y + entity.height / 2);
      ctx.rotate((entity.rotation || 0) * Math.PI / 180);
      if (image) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, -entity.width / 2, -entity.height / 2, entity.width, entity.height);
      } else {
        ctx.fillStyle = isPlayer ? '#7c9cff' : entity.configs.enemy ? '#e87982' : '#71839d';
        ctx.fillRect(-entity.width / 2, -entity.height / 2, entity.width, entity.height);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function tick(time) {
    if (!running) return;
    const delta = previousTime ? Math.min(40, time - previousTime) : 16.667;
    previousTime = time;
    const frameScale = delta / 16.667;
    if (!popupShown) {
      updatePlayer(frameScale, time);
      updateEnemies(frameScale);
    }
    draw();
    rafId = requestAnimationFrame(tick);
  }

  function onKeyDown(event) {
    if (event.code === leftCode || event.code === rightCode || event.code === jumpCode) event.preventDefault();
    if (event.code === jumpCode && !event.repeat && player.onGround && !popupShown) {
      player.vy = -jump;
      player.onGround = false;
    }
    keys.add(event.code);
  }
  function onKeyUp(event) { keys.delete(event.code); }
  function onBlur() { keys.clear(); }

  function start() {
    if (running) return;
    running = true;
    resize();
    setLife();
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    previousTime = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    keys.clear();
  }

  return { start, stop, resize, getLife: () => ({ currentLife, maxLife }) };
}

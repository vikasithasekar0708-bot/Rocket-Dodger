'use strict';

(() => {
  const canvas = document.querySelector('#game-canvas');
  const ctx = canvas.getContext('2d');
  const overlay = document.querySelector('#game-overlay');
  const startButton = document.querySelector('#start-button');
  const buttonLabel = document.querySelector('#button-label');
  const scoreElement = document.querySelector('#score');
  const bestScoreElement = document.querySelector('#best-score');
  const statusElement = document.querySelector('#game-status');
  const statusIndicator = document.querySelector('.hud-indicator');
  const overlayKicker = document.querySelector('#overlay-kicker');
  const overlayTitle = document.querySelector('#overlay-title');
  const overlayCopy = document.querySelector('#overlay-copy');
  const titleActions = document.querySelector('#title-actions');
  const instructionPanel = document.querySelector('#instruction-panel');
  const overlayHint = document.querySelector('#overlay-hint');
  const themeButtons = document.querySelectorAll('.theme-button');

  const WIDTH = 960;
  const HEIGHT = 600;
  const keys = new Set();
  const stars = Array.from({ length: 105 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    size: Math.random() * 1.7 + 0.4,
    alpha: Math.random() * 0.65 + 0.2,
    speed: Math.random() * 20 + 10,
  }));

  let rocket;
  let asteroids = [];
  let state = 'ready';
  let score = 0;
  let bestScore = loadBestScore();
  let spawnTimer = 0;
  let lastTime = 0;
  let animationId = 0;

  function loadBestScore() {
    try {
      return Number(window.localStorage.getItem('rocket-dodger-best')) || 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(value) {
    try {
      window.localStorage.setItem('rocket-dodger-best', String(value));
    } catch {
      // The game remains playable when browser storage is unavailable.
    }
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * pixelRatio);
    canvas.height = Math.round(rect.height * pixelRatio);
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  }

  function resetGame() {
    rocket = { x: 150, y: HEIGHT / 2, radius: 17, speed: 330, tilt: 0 };
    asteroids = [];
    score = 0;
    spawnTimer = 0;
    lastTime = 0;
    scoreElement.textContent = formatScore(0);
  }

  function formatScore(value) {
    return String(Math.floor(value)).padStart(5, '0');
  }

  function startGame() {
    if (state === 'playing') return;
    resetGame();
    state = 'playing';
    overlay.classList.add('hidden');
    statusElement.textContent = 'IN FLIGHT';
    statusIndicator.classList.add('active');
    cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(gameLoop);
  }

  function endGame() {
    state = 'over';
    statusElement.textContent = 'FLIGHT ENDED';
    statusIndicator.classList.remove('active');
    if (score > bestScore) {
      bestScore = score;
      saveBestScore(bestScore);
      bestScoreElement.textContent = formatScore(bestScore);
    }
    overlayKicker.textContent = 'FLIGHT COMPLETE';
    overlayTitle.innerHTML = 'FLIGHT<br><span>ENDED</span>';
    overlayCopy.textContent = `You traveled ${formatScore(score)} light-years. Think you can beat that?`;
    buttonLabel.textContent = 'TRY AGAIN';
    titleActions.hidden = false;
    instructionPanel.hidden = true;
    overlayHint.hidden = false;
    overlay.classList.remove('hidden');
  }

  function createAsteroid(x, y, radius, speed) {
    const points = Array.from({ length: 9 }, (_, index) => {
      const angle = (Math.PI * 2 * index) / 9;
      const variation = 0.72 + Math.random() * 0.5;
      return { x: Math.cos(angle) * radius * variation, y: Math.sin(angle) * radius * variation };
    });
    asteroids.push({
      x,
      y: Math.max(28, Math.min(HEIGHT - 28, y)),
      radius,
      points,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.8,
      speed,
    });
  }

  function spawnAsteroid() {
    const radius = 17 + Math.random() * 25;
    const x = WIDTH + radius;
    const y = 35 + Math.random() * (HEIGHT - 70);
    const speed = 185 + Math.min(score * 0.35, 145) + Math.random() * 65;
    createAsteroid(x, y, radius, speed);

    // Each wave includes loose fragments, scattering more hazards across the flight path.
    const fragmentCount = 2 + Math.floor(Math.random() * 3);
    for (let index = 0; index < fragmentCount; index += 1) {
      const offsetX = 28 + Math.random() * 78;
      const offsetY = (Math.random() - 0.5) * 145;
      createAsteroid(x + offsetX, y + offsetY, 7 + Math.random() * 10, speed * (0.88 + Math.random() * 0.22));
    }
  }

  function update(delta) {
    for (const star of stars) {
      star.x -= star.speed * delta;
      if (star.x < 0) {
        star.x = WIDTH;
        star.y = Math.random() * HEIGHT;
      }
    }

    if (state !== 'playing') return;

    const directionX = Number(keys.has('ArrowRight') || keys.has('d')) - Number(keys.has('ArrowLeft') || keys.has('a'));
    const directionY = Number(keys.has('ArrowDown') || keys.has('s')) - Number(keys.has('ArrowUp') || keys.has('w'));
    const length = Math.hypot(directionX, directionY) || 1;
    rocket.x = Math.max(34, Math.min(WIDTH - 34, rocket.x + (directionX / length) * rocket.speed * delta));
    rocket.y = Math.max(34, Math.min(HEIGHT - 34, rocket.y + (directionY / length) * rocket.speed * delta));
    rocket.tilt = directionY * 0.13;

    score += delta * 100;
    scoreElement.textContent = formatScore(score);

    spawnTimer -= delta;
    if (spawnTimer <= 0) {
      spawnAsteroid();
      spawnTimer = Math.max(0.38, 1.05 - score / 6500) + Math.random() * 0.3;
    }

    for (const asteroid of asteroids) {
      asteroid.x -= asteroid.speed * delta;
      asteroid.rotation += asteroid.spin * delta;
      const dx = rocket.x - asteroid.x;
      const dy = rocket.y - asteroid.y;
      if (Math.hypot(dx, dy) < rocket.radius + asteroid.radius * 0.72) {
        endGame();
        return;
      }
    }
    asteroids = asteroids.filter((asteroid) => asteroid.x + asteroid.radius > -10);
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, '#080d1b');
    gradient.addColorStop(1, '#101a32');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = 'rgba(116, 145, 201, 0.055)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); ctx.stroke();
    }
    for (let y = 0; y <= HEIGHT; y += 60) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); ctx.stroke();
    }

    for (const star of stars) {
      ctx.globalAlpha = star.alpha;
      ctx.fillStyle = '#d9e5ff';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawRocket() {
    const ship = rocket || { x: 150, y: HEIGHT / 2, radius: 17, tilt: 0 };
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.tilt);

    if (state === 'playing') {
      const flameLength = 12 + Math.random() * 12;
      const flame = ctx.createLinearGradient(-18, 0, -18 - flameLength, 0);
      flame.addColorStop(0, 'rgba(255, 188, 94, 0.95)');
      flame.addColorStop(1, 'rgba(255, 99, 86, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(-14 - flameLength, 0); ctx.lineTo(-14, 6); ctx.closePath(); ctx.fill();
    }

    ctx.shadowColor = 'rgba(196, 243, 107, 0.55)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#c4f36b';
    ctx.beginPath();
    ctx.moveTo(22, 0); ctx.lineTo(-14, -14); ctx.lineTo(-9, 0); ctx.lineTo(-14, 14); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f2f5ff';
    ctx.beginPath(); ctx.ellipse(2, 0, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6881a9';
    ctx.beginPath(); ctx.arc(4, 0, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawAsteroids() {
    for (const asteroid of asteroids) {
      ctx.save();
      ctx.translate(asteroid.x, asteroid.y);
      ctx.rotate(asteroid.rotation);
      ctx.beginPath();
      asteroid.points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.closePath();
      ctx.fillStyle = asteroid.radius < 14 ? '#526079' : '#29364c';
      ctx.strokeStyle = asteroid.radius < 14 ? '#a0aec7' : '#8090a9';
      ctx.lineWidth = 2;
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(8, 14, 29, 0.48)';
      ctx.beginPath(); ctx.arc(-asteroid.radius * 0.2, -asteroid.radius * 0.12, asteroid.radius * 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(asteroid.radius * 0.27, asteroid.radius * 0.2, asteroid.radius * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function draw() {
    drawBackground();
    drawAsteroids();
    drawRocket();
  }

  function gameLoop(timestamp) {
    const delta = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.04) : 0;
    lastTime = timestamp;
    update(delta);
    draw();
    if (state === 'playing') animationId = requestAnimationFrame(gameLoop);
  }

  startButton.addEventListener('click', startGame);
  document.querySelector('#instructions-button').addEventListener('click', () => {
    titleActions.hidden = true;
    instructionPanel.hidden = false;
    overlayHint.hidden = true;
  });
  document.querySelector('#back-button').addEventListener('click', () => {
    titleActions.hidden = false;
    instructionPanel.hidden = true;
    overlayHint.hidden = false;
  });
  themeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const theme = button.dataset.theme;
      document.body.dataset.theme = theme;
      themeButtons.forEach((option) => {
        const selected = option === button;
        option.classList.toggle('active', selected);
        option.setAttribute('aria-pressed', String(selected));
      });
    });
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) event.preventDefault();
    keys.add(key);
    if (key === 'Enter' && state !== 'playing' && !instructionPanel.hidden) return;
    if (key === 'Enter' && state !== 'playing') startGame();
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
  });
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('resize', resizeCanvas);

  bestScoreElement.textContent = formatScore(bestScore);
  resizeCanvas();
  draw();
})();

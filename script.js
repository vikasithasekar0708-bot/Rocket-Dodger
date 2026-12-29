'use strict';

(() => {
  const canvas = document.querySelector('#game-canvas');
  const ctx = canvas.getContext('2d');
  const overlay = document.querySelector('#game-overlay');
  const titleScreen = document.querySelector('#title-screen');
  const countdownOverlay = document.querySelector('#launch-countdown');
  const countdownValue = document.querySelector('#countdown-value');
  const countdownCaption = document.querySelector('.countdown-caption');
  const countdownLevel = document.querySelector('#countdown-level');
  const startButton = document.querySelector('#start-button');
  const buttonLabel = document.querySelector('#button-label');
  const scoreElement = document.querySelector('#score');
  const bestScoreElement = document.querySelector('#best-score');
  const pickupTotalElement = document.querySelector('#pickup-total');
  const statusElement = document.querySelector('#game-status');
  const gameLevelElement = document.querySelector('#game-level');
  const statusIndicator = document.querySelector('.hud-indicator');
  const pauseButton = document.querySelector('#pause-button');
  const pauseLabel = document.querySelector('#pause-label');
  const pauseIcon = document.querySelector('#pause-icon');
  const restartButton = document.querySelector('#restart-button');
  const pauseOverlay = document.querySelector('#pause-overlay');
  const resumeButton = document.querySelector('#resume-button');
  const missionClock = document.querySelector('#mission-clock');
  const missionTrack = document.querySelector('#mission-track');
  const missionProgress = document.querySelector('#mission-progress');
  const overlayKicker = document.querySelector('#overlay-kicker');
  const overlayTitle = document.querySelector('#overlay-title');
  const overlayCopy = document.querySelector('#overlay-copy');
  const titleActions = document.querySelector('#title-actions');
  const instructionPanel = document.querySelector('#instruction-panel');
  const overlayHint = document.querySelector('#overlay-hint');
  const themeButtons = document.querySelectorAll('.theme-button');
  const touchButtons = document.querySelectorAll('.touch-button');
  const soundButton = document.querySelector('#sound-button');
  const soundIcon = document.querySelector('#sound-icon');
  const soundLabel = document.querySelector('#sound-label');

  const WIDTH = 960;
  const HEIGHT = 600;
  const TRAINING_DURATION = 45;
  const ADVANCED_DURATION = 60;
  const PLATFORM_LANES = 8;
  const THEMES = ['blue', 'purple', 'red', 'green'];
  const keys = new Set();
  const touchDirections = new Set();
  const stars = Array.from({ length: 105 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    size: Math.random() * 1.7 + 0.4,
    alpha: Math.random() * 0.65 + 0.2,
    speed: Math.random() * 20 + 10,
  }));

  let rocket;
  let asteroids = [];
  let fireballs = [];
  let collectibles = [];
  let exhaustParticles = [];
  let exhaustEmitter = 0;
  let collectionParticles = [];
  let collectionRings = [];
  let scorePopups = [];
  let obstacleRows = [];
  let crashParticles = [];
  let crashElapsed = 0;
  let crashDuration = 1.05;
  let crashOrigin = { x: 0, y: 0 };
  let crashColor = '130, 222, 255';
  let state = 'ready';
  let currentLevel = 1;
  let score = 0;
  let bestScore = Math.floor(loadBestScore());
  let savedBestScore = bestScore;
  let missionTimeRemaining = TRAINING_DURATION;
  let spawnTimer = 0;
  let fireballTimer = 0;
  let collectibleTimer = 0;
  let collectedCount = 0;
  let trainingWave = 0;
  let platformTimer = 0;
  let lastTime = 0;
  let animationId = 0;
  let countdownTimer = 0;
  let themeCanvasColors = {
    start: '#080d1b',
    end: '#101a32',
    gridRgb: '116, 145, 201',
    accentRgb: '83, 191, 255',
  };
  let audioEnabled = loadSoundSetting();
  let audioContext = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let musicOscillators = [];
  let musicTimer = null;
  let musicStep = 0;
  let thrusterGain = null;
  let thrusterOscillator = null;
  let movementSoundActive = false;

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

  function loadSoundSetting() {
    try {
      return window.localStorage.getItem('rocket-dodger-sound') === 'on';
    } catch {
      return false;
    }
  }

  function updateSoundButton() {
    soundLabel.textContent = audioEnabled ? 'SOUND ON' : 'SOUND OFF';
    soundIcon.textContent = audioEnabled ? '♫' : '♪';
    soundButton.setAttribute('aria-pressed', String(audioEnabled));
    soundButton.setAttribute('aria-label', audioEnabled ? 'Turn sound off' : 'Turn sound on');
    soundButton.title = audioEnabled ? 'Turn sound off' : 'Turn sound on';
  }

  function initializeAudio() {
    if (audioContext) {
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
      return true;
    }

    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      soundButton.disabled = true;
      soundButton.title = 'Web Audio is not supported in this browser';
      return false;
    }

    audioContext = new AudioContextConstructor();
    masterGain = audioContext.createGain();
    musicGain = audioContext.createGain();
    sfxGain = audioContext.createGain();
    masterGain.gain.value = audioEnabled ? 0.68 : 0;
    musicGain.gain.value = 0.0001;
    sfxGain.gain.value = 0.78;
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(audioContext.destination);

    const filter = audioContext.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 360;
    thrusterGain = audioContext.createGain();
    thrusterGain.gain.value = 0.0001;
    thrusterOscillator = audioContext.createOscillator();
    thrusterOscillator.type = 'sawtooth';
    thrusterOscillator.frequency.value = 88;
    thrusterOscillator.connect(filter);
    filter.connect(thrusterGain);
    thrusterGain.connect(sfxGain);
    thrusterOscillator.start();

    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    return true;
  }

  function setSoundEnabled(enabled) {
    audioEnabled = Boolean(enabled);
    updateSoundButton();
    try {
      window.localStorage.setItem('rocket-dodger-sound', audioEnabled ? 'on' : 'off');
    } catch {
      // The sound toggle remains usable when browser storage is unavailable.
    }

    if (audioEnabled) {
      if (!initializeAudio()) {
        audioEnabled = false;
        updateSoundButton();
        return;
      }
      masterGain.gain.setTargetAtTime(0.68, audioContext.currentTime, 0.04);
      if (state !== 'paused' && state !== 'crashing') startMusic();
      return;
    }

    stopMusic();
    setThrusterActive(false);
    if (masterGain) masterGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.025);
  }

  function playTone(frequency, duration, waveform, volume, destination, endFrequency, delay = 0) {
    if (!audioEnabled || !audioContext || !destination) return;
    const startAt = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startAt + duration);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), startAt + Math.min(0.025, duration * 0.2));
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(envelope);
    envelope.connect(destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
  }

  function startMusic() {
    if (!audioEnabled || !initializeAudio() || musicTimer !== null) return;
    const now = audioContext.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(0.62, now, 0.18);

    [[110, 0.045], [164.81, 0.022], [220, 0.012]].forEach(([frequency, volume]) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.value = volume;
      oscillator.connect(gain);
      gain.connect(musicGain);
      oscillator.start();
      musicOscillators.push(oscillator);
    });

    const notes = [440, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 392];
    const playNextNote = () => {
      if (state === 'paused' || state === 'crashing' || !audioEnabled) return;
      playTone(notes[musicStep % notes.length], 0.42, 'sine', 0.045, musicGain);
      musicStep += 1;
    };
    playNextNote();
    musicTimer = window.setInterval(playNextNote, 720);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
    if (!audioContext || !musicGain) return;
    const now = audioContext.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(0.0001, now, 0.06);
    musicOscillators.forEach((oscillator) => {
      try {
        oscillator.stop(now + 0.3);
      } catch {
        // Oscillators that already stopped need no further cleanup.
      }
    });
    musicOscillators = [];
  }

  function setThrusterActive(active) {
    const shouldPlay = Boolean(active && audioEnabled && state === 'playing');
    if (movementSoundActive === shouldPlay) return;
    movementSoundActive = shouldPlay;
    if (!thrusterGain || !audioContext) return;
    const now = audioContext.currentTime;
    thrusterGain.gain.cancelScheduledValues(now);
    thrusterGain.gain.setTargetAtTime(shouldPlay ? 0.055 : 0.0001, now, 0.055);
  }

  function playPickupSound() {
    if (!audioEnabled || !initializeAudio()) return;
    [659.25, 880, 1174.66].forEach((frequency, index) => {
      playTone(frequency, 0.18, 'sine', 0.095, sfxGain, undefined, index * 0.045);
    });
  }

  function playExplosionSound() {
    if (!audioEnabled || !initializeAudio()) return;
    playTone(145, 0.48, 'sawtooth', 0.16, sfxGain, 42);

    const duration = 0.36;
    const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * duration), audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / data.length);
    const noise = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const envelope = audioContext.createGain();
    const now = audioContext.currentTime;
    noise.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + duration);
    envelope.gain.setValueAtTime(0.11, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    noise.connect(filter);
    filter.connect(envelope);
    envelope.connect(sfxGain);
    noise.start(now);
    noise.stop(now + duration);
  }

  function loadTheme() {
    try {
      const savedTheme = window.localStorage.getItem('rocket-dodger-theme');
      return THEMES.includes(savedTheme) ? savedTheme : 'blue';
    } catch {
      return 'blue';
    }
  }

  function applyTheme(theme) {
    const selectedTheme = THEMES.includes(theme) ? theme : 'blue';
    document.body.dataset.theme = selectedTheme;
    themeCanvasColors = {
      start: getComputedStyle(document.body).getPropertyValue('--canvas-start').trim(),
      end: getComputedStyle(document.body).getPropertyValue('--canvas-end').trim(),
      gridRgb: getComputedStyle(document.body).getPropertyValue('--canvas-grid-rgb').trim(),
      accentRgb: getComputedStyle(document.body).getPropertyValue('--theme-accent-rgb').trim(),
    };
    themeButtons.forEach((button) => {
      const selected = button.dataset.theme === selectedTheme;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    try {
      window.localStorage.setItem('rocket-dodger-theme', selectedTheme);
    } catch {
      // Theme selection still works when browser storage is unavailable.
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
    rocket = { x: 150, y: HEIGHT - 58, radius: 17, speed: 420, tilt: 0, velocityX: 0, velocityY: 0 };
    asteroids = [];
    fireballs = [];
    collectibles = [];
    exhaustParticles = [];
    exhaustEmitter = 0;
    collectionParticles = [];
    collectionRings = [];
    scorePopups = [];
    obstacleRows = [];
    crashParticles = [];
    crashElapsed = 0;
    score = 0;
    collectedCount = 0;
    collectibleTimer = currentLevel === 1 ? 1.5 : 0.9;
    missionTimeRemaining = currentLevel === 1 ? TRAINING_DURATION : ADVANCED_DURATION;
    trainingWave = 0;
    spawnTimer = currentLevel === 1 ? 0.55 : 0.4;
    fireballTimer = currentLevel === 1 ? 4.5 : 3.2;
    platformTimer = currentLevel === 2 ? 3.5 : 0;
    lastTime = 0;
    scoreElement.textContent = formatScore(0);
    pickupTotalElement.textContent = '✦ 0';
    updateMissionHud();
  }

  function formatScore(value) {
    return String(Math.floor(value)).padStart(5, '0');
  }

  function updateScoreDisplay(persistRecord = false) {
    const currentScore = Math.floor(score);
    scoreElement.textContent = formatScore(currentScore);

    if (currentScore > bestScore) {
      bestScore = currentScore;
      bestScoreElement.textContent = formatScore(bestScore);
    }

    if (persistRecord && bestScore > savedBestScore) {
      saveBestScore(bestScore);
      savedBestScore = bestScore;
    }
  }

  function formatMissionTime(seconds) {
    const remaining = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(remaining / 60);
    const secondsPart = String(remaining % 60).padStart(2, '0');
    return `${String(minutes).padStart(2, '0')}:${secondsPart}`;
  }

  function updateMissionHud() {
    const duration = currentLevel === 1 ? TRAINING_DURATION : ADVANCED_DURATION;
    missionClock.textContent = formatMissionTime(missionTimeRemaining);
    missionTrack.classList.remove('endless');
    missionProgress.style.width = `${((duration - missionTimeRemaining) / duration) * 100}%`;
  }

  function updateActionControls() {
    const paused = state === 'paused';
    pauseButton.disabled = state !== 'playing' && !paused;
    pauseButton.setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
    pauseButton.title = paused ? 'Resume game' : 'Pause game';
    pauseLabel.textContent = paused ? 'RESUME' : 'PAUSE';
    pauseIcon.textContent = paused ? '▶' : 'Ⅱ';
    pauseButton.classList.toggle('is-paused', paused);
    pauseOverlay.hidden = !paused;
    statusIndicator.classList.toggle('paused', paused);
  }

  function launchLevel() {
    countdownOverlay.hidden = true;
    countdownTimer = 0;
    state = 'playing';
    overlay.classList.add('hidden');
    gameLevelElement.textContent = currentLevel === 1 ? 'LEVEL 01 · TRAINING' : 'LEVEL 02 · ADVANCED';
    statusElement.textContent = 'IN FLIGHT';
    statusIndicator.classList.add('active');
    updateActionControls();
    setThrusterActive(false);
    if (audioEnabled) startMusic();
    cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(gameLoop);
  }

  function setTitleScreenMode(mode = '') {
    titleScreen.classList.remove('is-game-over', 'is-level-complete');
    if (mode) titleScreen.classList.add(mode);
  }

  function beginCountdown() {
    window.clearTimeout(countdownTimer);
    cancelAnimationFrame(animationId);
    stopMusic();
    setThrusterActive(false);
    keys.clear();
    touchDirections.clear();
    touchButtons.forEach((button) => button.classList.remove('pressed'));
    resetGame();
    setTitleScreenMode();
    state = 'countdown';
    statusElement.textContent = 'COUNTDOWN';
    statusIndicator.classList.remove('active', 'paused');
    gameLevelElement.textContent = currentLevel === 1 ? 'LEVEL 01 · TRAINING' : 'LEVEL 02 · ADVANCED';
    countdownLevel.textContent = gameLevelElement.textContent;
    countdownCaption.textContent = 'PREPARE FOR LAUNCH';
    overlay.classList.add('hidden');
    pauseOverlay.hidden = true;
    countdownOverlay.hidden = false;
    updateActionControls();
    draw();

    let step = 0;
    const showCountdownStep = () => {
      if (state !== 'countdown') return;
      const launching = step === 3;
      countdownValue.textContent = launching ? 'GO!' : String(3 - step);
      countdownCaption.textContent = launching ? 'IGNITION' : 'PREPARE FOR LAUNCH';
      countdownValue.classList.remove('countdown-pop', 'countdown-launch');
      void countdownValue.offsetWidth;
      countdownValue.classList.add(launching ? 'countdown-launch' : 'countdown-pop');

      if (launching) {
        statusElement.textContent = 'LAUNCHING';
        countdownTimer = window.setTimeout(launchLevel, 620);
        return;
      }

      countdownTimer = window.setTimeout(() => {
        step += 1;
        showCountdownStep();
      }, 800);
    };

    showCountdownStep();
  }

  function startGame() {
    if (state === 'playing' || state === 'paused' || state === 'crashing' || state === 'countdown') return;
    if (state === 'complete' && currentLevel === 1) currentLevel = 2;
    beginCountdown();
  }

  function restartGame() {
    cancelAnimationFrame(animationId);
    updateScoreDisplay(true);
    keys.clear();
    touchDirections.clear();
    touchButtons.forEach((button) => button.classList.remove('pressed'));
    beginCountdown();
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      cancelAnimationFrame(animationId);
      lastTime = 0;
      keys.clear();
      touchDirections.clear();
      touchButtons.forEach((button) => button.classList.remove('pressed'));
      statusElement.textContent = 'PAUSED';
      statusIndicator.classList.remove('active');
      updateActionControls();
      stopMusic();
      setThrusterActive(false);
      return;
    }

    if (state === 'paused') {
      state = 'playing';
      lastTime = 0;
      statusElement.textContent = 'IN FLIGHT';
      statusIndicator.classList.add('active');
      updateActionControls();
      if (audioEnabled) startMusic();
      animationId = requestAnimationFrame(gameLoop);
    }
  }

  function endGame(impactX = rocket.x, impactY = rocket.y, color = '130, 222, 255') {
    if (state !== 'playing') return;
    updateScoreDisplay(true);
    state = 'crashing';
    updateActionControls();
    stopMusic();
    setThrusterActive(false);
    playExplosionSound();
    keys.clear();
    touchDirections.clear();
    touchButtons.forEach((button) => button.classList.remove('pressed'));
    statusElement.textContent = 'IMPACT';
    statusIndicator.classList.remove('active');
    crashElapsed = 0;
    crashOrigin = { x: impactX, y: impactY };
    crashColor = color;
    crashParticles = [];

    const explosionColors = [
      '#fff8d8',
      '#ffe27a',
      '#ff9e44',
      '#ff5b6b',
      '#d27cff',
      '#6ce8ff',
      `rgba(${color}, 1)`,
    ];
    for (let index = 0; index < 72; index += 1) {
      const angle = (Math.PI * 2 * index) / 72 + (Math.random() - 0.5) * 0.36;
      const speed = 80 + Math.random() * 290;
      const life = 0.52 + Math.random() * 0.65;
      const roll = Math.random();
      crashParticles.push({
        x: impactX,
        y: impactY,
        velocityX: Math.cos(angle) * speed,
        velocityY: Math.sin(angle) * speed,
        size: 2 + Math.random() * 5,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 12,
        shape: roll < 0.35 ? 'diamond' : roll < 0.68 ? 'shard' : 'spark',
        life,
        maxLife: life,
        color: explosionColors[Math.floor(Math.random() * explosionColors.length)],
      });
    }
  }

  function finishGameOver() {
    state = 'over';
    stopMusic();
    setTitleScreenMode('is-game-over');
    statusElement.textContent = 'MISSION FAILED';
    statusIndicator.classList.remove('active');
    updateScoreDisplay(true);
    overlayKicker.textContent = `LEVEL 0${currentLevel} // GAME OVER`;
    overlayTitle.innerHTML = 'GAME<br><span>OVER</span>';
    overlayCopy.textContent = currentLevel === 1
      ? `Training flight ended at ${formatMissionTime(missionTimeRemaining)}. Relaunch and practice your dodging.`
      : `You traveled ${formatScore(score)} light-years. Ready to take another run?`;
    buttonLabel.textContent = `RETRY LEVEL 0${currentLevel}`;
    titleActions.hidden = false;
    instructionPanel.hidden = true;
    overlayHint.hidden = false;
    overlayHint.innerHTML = 'PRESS <kbd>ENTER</kbd> TO LAUNCH';
    overlay.classList.remove('hidden');
    updateActionControls();
  }

  function updateCrashEffects(delta) {
    crashElapsed += delta;
    for (const particle of crashParticles) {
      particle.life -= delta;
      particle.x += particle.velocityX * delta;
      particle.y += particle.velocityY * delta;
      particle.velocityX *= Math.exp(-1.5 * delta);
      particle.velocityY = particle.velocityY * Math.exp(-1.5 * delta) + 115 * delta;
      particle.rotation += particle.spin * delta;
    }
    crashParticles = crashParticles.filter((particle) => particle.life > 0);
    for (const particle of exhaustParticles) {
      particle.life -= delta;
      particle.x += particle.velocityX * delta;
      particle.y += particle.velocityY * delta;
      particle.size += delta * 5.5;
    }
    exhaustParticles = exhaustParticles.filter((particle) => particle.life > 0);
    if (crashElapsed >= crashDuration) finishGameOver();
  }

  function rocketCollidesWithAsteroid(asteroid) {
    const dx = asteroid.x - rocket.x;
    const dy = asteroid.y - rocket.y;
    const angle = rocket.tilt - Math.PI / 2;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const localX = dx * cosine + dy * sine;
    const localY = -dx * sine + dy * cosine;
    const nearestX = Math.max(-26, Math.min(29, localX));
    const nearestY = Math.max(-17, Math.min(17, localY));
    return Math.hypot(localX - nearestX, localY - nearestY) <= asteroid.radius * 0.85;
  }

  function completeTrainingMission() {
    state = 'complete';
    stopMusic();
    setTitleScreenMode('is-level-complete');
    statusElement.textContent = 'LEVEL CLEAR';
    statusIndicator.classList.remove('active');
    missionTimeRemaining = 0;
    updateMissionHud();
    updateScoreDisplay(true);
    overlayKicker.textContent = '45 SECOND TRAINING // COMPLETE';
    overlayTitle.innerHTML = 'LEVEL 01<br><span>CLEAR</span>';
    overlayCopy.textContent = 'Training complete. You are cleared for faster, unpredictable meteor patterns.';
    buttonLabel.textContent = 'CONTINUE TO LEVEL 02';
    titleActions.hidden = false;
    instructionPanel.hidden = true;
    overlayHint.hidden = false;
    overlayHint.innerHTML = 'PRESS <kbd>ENTER</kbd> TO CONTINUE';
    overlay.classList.remove('hidden');
    updateActionControls();
  }

  function completeAdvancedMission() {
    state = 'complete';
    stopMusic();
    setTitleScreenMode('is-level-complete');
    statusElement.textContent = 'LEVEL CLEAR';
    statusIndicator.classList.remove('active');
    missionTimeRemaining = 0;
    updateMissionHud();
    updateScoreDisplay(true);
    overlayKicker.textContent = '60 SECOND ADVANCED // COMPLETE';
    overlayTitle.innerHTML = 'LEVEL 02<br><span>COMPLETE</span>';
    overlayCopy.textContent = 'Advanced mission complete. You cleared the densest meteor and platform field.';
    buttonLabel.textContent = 'REPLAY LEVEL 02';
    titleActions.hidden = false;
    instructionPanel.hidden = true;
    overlayHint.hidden = false;
    overlayHint.innerHTML = 'PRESS <kbd>ENTER</kbd> TO REPLAY';
    overlay.classList.remove('hidden');
    updateActionControls();
  }

  function createAsteroid(x, y, radius, velocityX, velocityY, type = 'falling', waveAmplitude = 0) {
    const points = Array.from({ length: 10 }, (_, index) => {
      const angle = (Math.PI * 2 * index) / 10;
      const variation = 0.74 + Math.random() * 0.42;
      return { x: Math.cos(angle) * radius * variation, y: Math.sin(angle) * radius * variation };
    });
    const craters = Array.from({ length: 2 + Math.floor(Math.random() * 3) }, () => {
      const angle = Math.random() * Math.PI * 2;
      const distance = radius * (0.12 + Math.random() * 0.42);
      return {
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance,
        radius: radius * (0.09 + Math.random() * 0.095),
      };
    });
    const glowColor = type === 'sweeper'
      ? '116, 218, 255'
      : type === 'weaving'
        ? '194, 147, 255'
        : Math.random() < 0.75 ? '255, 166, 105' : '142, 194, 255';

    asteroids.push({
      x,
      y,
      radius,
      points,
      craters,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * (0.65 + 1.1 * (Math.hypot(velocityX, velocityY) / 300)),
      velocityX,
      velocityY,
      speed: Math.hypot(velocityX, velocityY),
      type,
      age: 0,
      originX: x,
      waveAmplitude,
      waveFrequency: 1.2 + Math.random() * 1.1,
      wavePhase: Math.random() * Math.PI * 2,
      glowColor,
    });
  }

  function spawnFireball() {
    const radius = 13 + Math.random() * 9;
    fireballs.push({
      x: radius + Math.random() * (WIDTH - radius * 2),
      y: -radius - 8,
      radius,
      velocityX: (Math.random() - 0.5) * 90,
      velocityY: 215 + Math.random() * 105 + (currentLevel === 2 ? 35 : 0),
      age: 0,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  function spawnAsteroid() {
    if (currentLevel === 1) {
      spawnTrainingAsteroids();
      return;
    }

    const radius = 12 + Math.random() * 27;
    const difficulty = Math.min(score / 1300, 1);
    const difficultyBoost = Math.min(score * 0.1, 125);
    const speedScale = (1 + difficulty * 0.48) * 1.28;
    const sizeFactor = radius < 17 ? 1.2 : radius > 30 ? 0.82 : 1;
    const patternRoll = Math.random();
    let pattern = 'falling';
    if (patternRoll < 0.38 + difficulty * 0.08) pattern = 'sweeper';
    else if (patternRoll < 0.66 + difficulty * 0.08) pattern = 'diagonal';
    else if (patternRoll < 0.86 + difficulty * 0.06) pattern = 'weaving';

    if (pattern === 'sweeper') {
      const direction = Math.random() < 0.5 ? 1 : -1;
      const horizontalSpeed = direction * (210 + Math.random() * 145 + difficultyBoost) * speedScale;
      const verticalSpeed = (Math.random() - 0.5) * (35 + difficulty * 80);
      const startX = direction > 0 ? -radius - 8 : WIDTH + radius + 8;
      const startY = 55 + Math.random() * (HEIGHT - 110);
      createAsteroid(startX, startY, radius, horizontalSpeed, verticalSpeed, pattern);
    } else {
      const x = radius + Math.random() * (WIDTH - radius * 2);
      const y = -radius - Math.random() * 75;
      const verticalSpeed = (145 + Math.random() * 135 + difficultyBoost) * sizeFactor * speedScale;
      let horizontalSpeed = (Math.random() - 0.5) * 68;
      let waveAmplitude = 0;

      if (pattern === 'diagonal') {
        horizontalSpeed += (Math.random() < 0.5 ? -1 : 1) * (105 + Math.random() * 105) * speedScale;
      } else if (pattern === 'weaving') {
        horizontalSpeed += (Math.random() - 0.5) * 48;
        waveAmplitude = 38 + Math.random() * (45 + difficulty * 95);
      }

      createAsteroid(x, y, radius, horizontalSpeed, verticalSpeed, pattern, waveAmplitude);
    }

    // At higher scores, the same wave can contain more fragments and tighter spacing.
    const fragmentCount = 2 + Math.floor(Math.random() * (2 + Math.floor(difficulty * 2)));
    for (let index = 0; index < fragmentCount; index += 1) {
      const fragmentRadius = 7 + Math.random() * 11;
      const fragmentX = fragmentRadius + Math.random() * (WIDTH - fragmentRadius * 2);
      const fragmentSpeed = (170 + Math.random() * 145 + difficultyBoost) * speedScale;
      const fragmentPattern = difficulty > 0.35 && Math.random() < 0.42 ? 'diagonal' : 'falling';
      const fragmentVelocityX = fragmentPattern === 'diagonal'
        ? (Math.random() < 0.5 ? -1 : 1) * (85 + Math.random() * 115) * speedScale
        : (Math.random() - 0.5) * 90;
      createAsteroid(
        fragmentX,
        -fragmentRadius - 20 - Math.random() * 125,
        fragmentRadius,
        fragmentVelocityX,
        fragmentSpeed,
        fragmentPattern,
      );
    }
  }

  function spawnTrainingAsteroids() {
    const pattern = trainingWave % 4;
    trainingWave += 1;

    const radius = 14 + Math.random() * 8;
    const x = 70 + Math.random() * (WIDTH - 140);
    const y = -radius - Math.random() * 50;
    const speed = 180 + Math.random() * 45;
    createAsteroid(x, y, radius, (Math.random() - 0.5) * 26, speed, 'training');

    if (pattern === 2) {
      const partnerRadius = 13 + Math.random() * 6;
      const partnerX = x < WIDTH / 2
        ? Math.min(WIDTH - partnerRadius - 28, x + 170 + Math.random() * 55)
        : Math.max(partnerRadius + 28, x - 170 - Math.random() * 55);
      createAsteroid(partnerX, y - Math.random() * 22, partnerRadius, (Math.random() - 0.5) * 24, speed * 0.96, 'training');
    } else if (pattern === 3) {
      const staggerRadius = 12 + Math.random() * 5;
      const staggerX = x < WIDTH / 2
        ? WIDTH - 90 - Math.random() * 150
        : 90 + Math.random() * 150;
      createAsteroid(staggerX, y - 110 - Math.random() * 35, staggerRadius, (Math.random() - 0.5) * 30, speed * 1.04, 'training');
    }
  }

  function spawnCollectibleWave() {
    const kinds = ['star', 'gem', 'diamond', 'coin', 'planet'];
    const colors = {
      star: '#fff18a',
      gem: '#6fffc1',
      diamond: '#75eaff',
      coin: '#ffc95e',
      planet: '#d3a0ff',
    };
    const count = currentLevel === 1
      ? 1 + Number(Math.random() < 0.3)
      : 2 + Math.floor(Math.random() * 2);

    for (let index = 0; index < count; index += 1) {
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const radius = kind === 'planet' ? 16 : 12 + Math.random() * 3;
      let x = 70 + Math.random() * (WIDTH - 140);
      const y = 90 + Math.random() * (HEIGHT - 180);
      if (rocket && Math.hypot(x - rocket.x, y - rocket.y) < 135) {
        x = Math.max(70, Math.min(WIDTH - 70, x + (x < WIDTH / 2 ? 240 : -240)));
      }

      collectibles.push({
        kind,
        color: colors[kind],
        value: 5,
        x,
        y,
        originX: x,
        originY: y,
        radius,
        age: 0,
        life: currentLevel === 1 ? 11 : 9,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2,
        drift: 7 + Math.random() * 12,
      });
    }
  }

  function burstCollectionParticles(collectible) {
    const particleCount = 34;
    const colors = [collectible.color, '#fff5ce', '#8cecff', '#c99aff', '#ff9e74'];
    for (let index = 0; index < particleCount; index += 1) {
      const angle = (Math.PI * 2 * index) / particleCount + (Math.random() - 0.5) * 0.35;
      const speed = 75 + Math.random() * 185;
      const life = 0.42 + Math.random() * 0.48;
      collectionParticles.push({
        x: collectible.x,
        y: collectible.y,
        velocityX: Math.cos(angle) * speed + (Math.random() - 0.5) * 22,
        velocityY: Math.sin(angle) * speed - 16,
        size: 1.4 + Math.random() * 2.8,
        color: colors[Math.floor(Math.random() * colors.length)],
        shape: Math.random() < 0.36 ? 'diamond' : 'circle',
        spin: (Math.random() - 0.5) * 12,
        glow: 8 + Math.random() * 12,
        life,
        maxLife: life,
      });
    }

    collectionRings.push({ x: collectible.x, y: collectible.y, color: collectible.color, life: 0.42, maxLife: 0.42 });
    scorePopups.push({ x: collectible.x, y: collectible.y - 8, life: 0.85, maxLife: 0.85 });
  }

  function updateCollectibles(delta) {
    collectibleTimer -= delta;
    if (collectibleTimer <= 0) {
      spawnCollectibleWave();
      collectibleTimer = currentLevel === 1
        ? 2.7 + Math.random() * 0.9
        : Math.max(1.15, 1.8 - score / 18000) + Math.random() * 0.45;
    }

    const remaining = [];
    for (const collectible of collectibles) {
      collectible.age += delta;
      collectible.life -= delta;
      collectible.x = collectible.originX + Math.sin(collectible.phase + collectible.age * 1.15) * collectible.drift;
      collectible.y = collectible.originY + Math.sin(collectible.phase + collectible.age * 1.8) * 10;
      collectible.rotation += collectible.spin * delta;

      if (Math.hypot(rocket.x - collectible.x, rocket.y - collectible.y) < rocket.radius + collectible.radius + 6) {
        score += collectible.value;
        playPickupSound();
        updateScoreDisplay(true);
        collectedCount += 1;
        pickupTotalElement.textContent = `✦ ${collectedCount}`;
        burstCollectionParticles(collectible);
      } else if (collectible.life > 0) {
        remaining.push(collectible);
      }
    }
    collectibles = remaining;

    for (const particle of collectionParticles) {
      particle.life -= delta;
      particle.x += particle.velocityX * delta;
      particle.y += particle.velocityY * delta;
      particle.velocityX *= Math.exp(-2.2 * delta);
      particle.velocityY = particle.velocityY * Math.exp(-2.2 * delta) + 35 * delta;
      particle.rotation = (particle.rotation || 0) + (particle.spin || 0) * delta;
    }
    collectionParticles = collectionParticles.filter((particle) => particle.life > 0);

    for (const ring of collectionRings) ring.life -= delta;
    collectionRings = collectionRings.filter((ring) => ring.life > 0);

    for (const popup of scorePopups) {
      popup.life -= delta;
      popup.y -= 30 * delta;
    }
    scorePopups = scorePopups.filter((popup) => popup.life > 0);
  }

  function spawnPlatformPattern() {
    const firstGap = 1 + Math.floor(Math.random() * (PLATFORM_LANES - 2));
    const direction = Math.random() < 0.5 ? 1 : -1;
    const difficultyBoost = Math.min(score * 0.025, 65);

    for (let rowIndex = 0; rowIndex < 2; rowIndex += 1) {
      const gapLane = rowIndex === 0
        ? firstGap
        : (firstGap + direction * (2 + Math.floor(Math.random() * 2)) + PLATFORM_LANES) % PLATFORM_LANES;
      obstacleRows.push({
        y: -34 - rowIndex * (132 + Math.random() * 25),
        height: 28 + Math.random() * 10,
        gapLane,
        speed: (190 + Math.random() * 45 + difficultyBoost) * 1.18,
        age: 0,
        phase: Math.random() * Math.PI * 2,
        drift: 12 + Math.random() * 18,
      });
    }
  }

  function updateExhaustParticles(delta, thrusting) {
    const emitInterval = thrusting ? 0.018 : 0.04;
    exhaustEmitter += delta;
    while (exhaustEmitter >= emitInterval) {
      exhaustEmitter -= emitInterval;
      const spread = thrusting ? 12 : 7;
      const tiltOffsetX = Math.sin(rocket.tilt || 0) * -22;
      const colors = thrusting
        ? ['#fff4cc', '#ffb35c', '#ff6e4a', '#6ce8ff']
        : ['#ffcf88', '#ff8d54', '#9a8cff'];
      const life = (thrusting ? 0.34 : 0.24) + Math.random() * 0.22;
      exhaustParticles.push({
        x: rocket.x + tiltOffsetX + (Math.random() - 0.5) * spread,
        y: rocket.y + 30 + Math.random() * 6,
        velocityX: -rocket.velocityX * 0.14 + (Math.random() - 0.5) * (thrusting ? 42 : 24),
        velocityY: (thrusting ? 145 : 95) + Math.random() * 55,
        size: (thrusting ? 3.2 : 2.1) + Math.random() * 2.6,
        color: colors[Math.floor(Math.random() * colors.length)],
        life,
        maxLife: life,
      });
    }

    for (const particle of exhaustParticles) {
      particle.life -= delta;
      particle.x += particle.velocityX * delta;
      particle.y += particle.velocityY * delta;
      particle.size += delta * 5.5;
    }
    exhaustParticles = exhaustParticles.filter((particle) => particle.life > 0);
  }

  function update(delta) {
    for (const star of stars) {
      star.x -= star.speed * delta;
      if (star.x < 0) {
        star.x = WIDTH;
        star.y = Math.random() * HEIGHT;
      }
    }

    if (state === 'crashing') {
      updateCrashEffects(delta);
      return;
    }
    if (state !== 'playing') {
      setThrusterActive(false);
      return;
    }

    const directionX = Number(keys.has('ArrowRight') || keys.has('d') || touchDirections.has('right')) - Number(keys.has('ArrowLeft') || keys.has('a') || touchDirections.has('left'));
    const directionY = Number(keys.has('ArrowDown') || keys.has('s')) - Number(keys.has('ArrowUp') || keys.has('w'));
    setThrusterActive(directionX !== 0 || directionY !== 0);
    const length = Math.hypot(directionX, directionY) || 1;
    const acceleration = rocket.speed * 5;
    const maxSpeed = rocket.speed;
    rocket.velocityX += (directionX / length) * acceleration * delta;
    rocket.velocityY += (directionY / length) * acceleration * delta;

    if (directionX === 0) rocket.velocityX *= Math.exp(-7 * delta);
    if (directionY === 0) rocket.velocityY *= Math.exp(-7 * delta);

    const velocity = Math.hypot(rocket.velocityX, rocket.velocityY);
    if (velocity > maxSpeed) {
      rocket.velocityX = (rocket.velocityX / velocity) * maxSpeed;
      rocket.velocityY = (rocket.velocityY / velocity) * maxSpeed;
    }

    const nextX = rocket.x + rocket.velocityX * delta;
    const nextY = rocket.y + rocket.velocityY * delta;
    const minX = 36;
    const maxX = WIDTH - 36;
    const minY = 30;
    const maxY = HEIGHT - 30;
    rocket.x = Math.max(minX, Math.min(maxX, nextX));
    rocket.y = Math.max(minY, Math.min(maxY, nextY));
    if (rocket.x === minX || rocket.x === maxX) rocket.velocityX = 0;
    if (rocket.y === minY || rocket.y === maxY) rocket.velocityY = 0;
    rocket.tilt = Math.max(-0.2, Math.min(0.2, rocket.velocityX / maxSpeed * 0.2));
    updateExhaustParticles(delta, directionX !== 0 || directionY !== 0);

    score += delta * 100;
    updateScoreDisplay();

    missionTimeRemaining = Math.max(0, missionTimeRemaining - delta);
    updateMissionHud();
    if (missionTimeRemaining <= 0) {
      if (currentLevel === 1) completeTrainingMission();
      else completeAdvancedMission();
      return;
    }

    spawnTimer -= delta;
    if (spawnTimer <= 0) {
      spawnAsteroid();
      spawnTimer = currentLevel === 1
        ? 0.95 + Math.random() * 0.25
        : Math.max(0.36, 0.78 - score / 30000) + Math.random() * 0.18;
    }

    fireballTimer -= delta;
    if (fireballTimer <= 0) {
      spawnFireball();
      fireballTimer = currentLevel === 1
        ? 6 + Math.random() * 2
        : 4.2 + Math.random() * 1.6;
    }

    if (currentLevel === 2) {
      platformTimer -= delta;
      if (platformTimer <= 0) {
        spawnPlatformPattern();
        platformTimer = Math.max(4.4, 6.4 - score / 6500) + Math.random() * 0.9;
      }

      for (const row of obstacleRows) {
        row.age += delta;
        row.y += row.speed * delta;
        row.offsetX = Math.sin(row.phase + row.age * 0.78) * row.drift;

        const laneWidth = WIDTH / PLATFORM_LANES;
        for (let lane = 0; lane < PLATFORM_LANES; lane += 1) {
          if (lane === row.gapLane) continue;
          const blockX = lane * laneWidth + 4 + row.offsetX;
          const blockWidth = laneWidth - 8;
          const overlapsX = Math.abs(rocket.x - (blockX + blockWidth / 2)) < blockWidth / 2 + 25;
          const overlapsY = Math.abs(rocket.y - row.y) < row.height / 2 + 12;
          if (overlapsX && overlapsY) {
            endGame(rocket.x, rocket.y, '116, 218, 255');
            return;
          }
        }
      }
      obstacleRows = obstacleRows.filter((row) => row.y - row.height / 2 < HEIGHT + 20);
    }

    for (const asteroid of asteroids) {
      asteroid.age += delta;
      asteroid.x = asteroid.originX + asteroid.velocityX * asteroid.age;
      if (asteroid.waveAmplitude) {
        asteroid.x += asteroid.waveAmplitude * (Math.sin(asteroid.wavePhase + asteroid.age * asteroid.waveFrequency) - Math.sin(asteroid.wavePhase));
      }
      asteroid.y += asteroid.velocityY * delta;
      asteroid.rotation += asteroid.spin * delta;
      if (rocketCollidesWithAsteroid(asteroid)) {
        endGame(rocket.x, rocket.y, asteroid.glowColor);
        return;
      }
    }
    asteroids = asteroids.filter((asteroid) =>
      asteroid.y - asteroid.radius < HEIGHT + 10
      && asteroid.x + asteroid.radius > -10
      && asteroid.x - asteroid.radius < WIDTH + 10,
    );

    for (const fireball of fireballs) {
      fireball.age += delta;
      fireball.x += fireball.velocityX * delta;
      fireball.y += fireball.velocityY * delta;
      fireball.pulse += delta * 8;
      if (Math.hypot(rocket.x - fireball.x, rocket.y - fireball.y) < rocket.radius + fireball.radius * 0.8) {
        endGame(rocket.x, rocket.y, '255, 112, 52');
        return;
      }
    }
    fireballs = fireballs.filter((fireball) =>
      fireball.y - fireball.radius < HEIGHT + 20
      && fireball.x + fireball.radius > -20
      && fireball.x - fireball.radius < WIDTH + 20,
    );
    updateCollectibles(delta);
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, themeCanvasColors.start);
    gradient.addColorStop(1, themeCanvasColors.end);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = `rgba(${themeCanvasColors.gridRgb}, 0.075)`;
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
    const ship = rocket || { x: 150, y: HEIGHT - 58, radius: 17, tilt: 0 };
    const time = performance.now() / 1000;
    const pulse = 0.82 + Math.sin(time * 18) * 0.12 + Math.random() * 0.12;
    const thrusting = state === 'playing';
    ctx.save();
    if (state === 'crashing') ctx.globalAlpha = Math.max(0, 1 - crashElapsed / 0.3);
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.tilt - Math.PI / 2);

    // Soft engine aura and layered animated exhaust trail.
    const engineGlow = ctx.createRadialGradient(-23, 0, 1, -23, 0, thrusting ? 45 * pulse : 28 * pulse);
    engineGlow.addColorStop(0, `rgba(${themeCanvasColors.accentRgb}, ${thrusting ? 0.66 : 0.4})`);
    engineGlow.addColorStop(0.35, `rgba(${themeCanvasColors.accentRgb}, 0.22)`);
    engineGlow.addColorStop(1, `rgba(${themeCanvasColors.accentRgb}, 0)`);
    ctx.fillStyle = engineGlow;
    ctx.beginPath(); ctx.ellipse(-23, 0, thrusting ? 48 * pulse : 31 * pulse, 22 * pulse, 0, 0, Math.PI * 2); ctx.fill();

    if (thrusting) {
      const flameLength = 27 + Math.random() * 20;
      const outerFlame = ctx.createLinearGradient(-19, 0, -19 - flameLength, 0);
      outerFlame.addColorStop(0, 'rgba(169, 244, 255, 0.96)');
      outerFlame.addColorStop(0.24, 'rgba(99, 177, 255, 0.83)');
      outerFlame.addColorStop(0.68, 'rgba(127, 111, 255, 0.38)');
      outerFlame.addColorStop(1, 'rgba(127, 111, 255, 0)');
      ctx.fillStyle = outerFlame;
      ctx.beginPath(); ctx.moveTo(-17, -7); ctx.quadraticCurveTo(-31, -3, -19 - flameLength, Math.sin(time * 27) * 3); ctx.quadraticCurveTo(-31, 4, -17, 7); ctx.closePath(); ctx.fill();

      const coreFlame = ctx.createLinearGradient(-18, 0, -49 - flameLength * 0.28, 0);
      coreFlame.addColorStop(0, '#f4ffff');
      coreFlame.addColorStop(0.42, '#a9f5ff');
      coreFlame.addColorStop(1, 'rgba(134, 200, 255, 0)');
      ctx.fillStyle = coreFlame;
      ctx.beginPath(); ctx.moveTo(-17, -3.2); ctx.quadraticCurveTo(-31, -1, -39 - flameLength * 0.32, 0); ctx.quadraticCurveTo(-31, 1, -17, 3.2); ctx.closePath(); ctx.fill();

      for (let index = 0; index < 3; index += 1) {
        const sparkX = -28 - Math.random() * (flameLength + 10);
        const sparkY = (Math.random() - 0.5) * 15;
        ctx.globalAlpha = 0.35 + Math.random() * 0.65;
        ctx.fillStyle = index % 2 ? '#f6d5ff' : '#a9faff';
        ctx.beginPath(); ctx.arc(sparkX, sparkY, 0.7 + Math.random() * 1.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (state !== 'crashing') {
      const idleFlame = ctx.createLinearGradient(-18, 0, -37, 0);
      idleFlame.addColorStop(0, 'rgba(160, 239, 255, 0.78)');
      idleFlame.addColorStop(1, 'rgba(110, 150, 255, 0)');
      ctx.fillStyle = idleFlame;
      ctx.beginPath(); ctx.moveTo(-18, -3); ctx.lineTo(-38 * pulse, 0); ctx.lineTo(-18, 3); ctx.closePath(); ctx.fill();
    }

    // Pair of swept stabilizer fins, with inset panels and illuminated edges.
    ctx.shadowColor = 'rgba(113, 169, 255, 0.5)';
    ctx.shadowBlur = 9;
    const finGradient = ctx.createLinearGradient(-20, -17, 5, 0);
    finGradient.addColorStop(0, '#53688e');
    finGradient.addColorStop(0.55, '#c6d6f1');
    finGradient.addColorStop(1, '#7389b2');
    ctx.fillStyle = finGradient;
    ctx.strokeStyle = 'rgba(218, 234, 255, 0.72)';
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(-26, -17); ctx.lineTo(-23, -5); ctx.lineTo(-16, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, 5); ctx.lineTo(-26, 17); ctx.lineTo(-23, 5); ctx.lineTo(-16, 1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;

    // Exhaust bell and metallic chassis.
    const nozzleGradient = ctx.createLinearGradient(-22, -7, -13, 7);
    nozzleGradient.addColorStop(0, '#24334f');
    nozzleGradient.addColorStop(0.5, '#a8bedf');
    nozzleGradient.addColorStop(1, '#435777');
    ctx.fillStyle = nozzleGradient;
    ctx.strokeStyle = '#d6e5ff';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-20, -6); ctx.lineTo(-11, -8); ctx.lineTo(-9, 0); ctx.lineTo(-11, 8); ctx.lineTo(-20, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7cecff';
    ctx.shadowColor = '#7cecff';
    ctx.shadowBlur = 12 * pulse;
    ctx.beginPath(); ctx.ellipse(-17, 0, 3.5, 4.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;

    const hullGradient = ctx.createLinearGradient(0, -12, 0, 12);
    hullGradient.addColorStop(0, '#f8fbff');
    hullGradient.addColorStop(0.24, '#9eb3d6');
    hullGradient.addColorStop(0.48, '#edf4ff');
    hullGradient.addColorStop(0.72, '#788eaf');
    hullGradient.addColorStop(1, '#dbe6f8');
    ctx.shadowColor = 'rgba(144, 182, 255, 0.56)';
    ctx.shadowBlur = 15;
    ctx.fillStyle = hullGradient;
    ctx.strokeStyle = '#ecf4ff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(29, 0);
    ctx.lineTo(17, -5);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-18, -7);
    ctx.lineTo(-15, 0);
    ctx.lineTo(-18, 7);
    ctx.lineTo(-8, 10);
    ctx.lineTo(17, 5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;

    // Nose cone, canopy, centerline and small mechanical details.
    const noseGradient = ctx.createLinearGradient(14, -5, 29, 0);
    noseGradient.addColorStop(0, '#d8e6ff');
    noseGradient.addColorStop(0.6, '#ffffff');
    noseGradient.addColorStop(1, '#a9c8ff');
    ctx.fillStyle = noseGradient;
    ctx.beginPath(); ctx.moveTo(29, 0); ctx.lineTo(14, -5); ctx.lineTo(18, 0); ctx.lineTo(14, 5); ctx.closePath(); ctx.fill();

    const canopyGradient = ctx.createLinearGradient(2, -6, 8, 5);
    canopyGradient.addColorStop(0, '#efffff');
    canopyGradient.addColorStop(0.35, '#5de2ff');
    canopyGradient.addColorStop(1, '#5069b1');
    ctx.fillStyle = canopyGradient;
    ctx.strokeStyle = 'rgba(237, 250, 255, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(5, 0, 7.4, 4.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath(); ctx.ellipse(3, -1.6, 2.2, 1, -0.3, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(65, 92, 136, 0.8)';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(-7, 8); ctx.moveTo(-11, 0); ctx.lineTo(14, 0); ctx.stroke();
    ctx.fillStyle = '#baf36f';
    ctx.shadowColor = '#c4f36b';
    ctx.shadowBlur = 8;
    ctx.fillRect(-10, -1, 5, 2);
    ctx.fillStyle = '#ffcb7a';
    ctx.fillRect(-14, -6, 2, 2);
    ctx.fillRect(-14, 4, 2, 2);
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(42, 59, 88, 0.82)';
    for (const rivetY of [-7, 7]) {
      ctx.beginPath(); ctx.arc(-3, rivetY, 0.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawFireballs() {
    for (const fireball of fireballs) {
      const angle = Math.atan2(fireball.velocityY, fireball.velocityX) - Math.PI / 2;
      const pulse = 0.9 + Math.sin(fireball.pulse) * 0.1;
      ctx.save();
      ctx.translate(fireball.x, fireball.y);
      ctx.rotate(angle);

      const tail = ctx.createLinearGradient(0, -fireball.radius * 3.2, 0, 0);
      tail.addColorStop(0, 'rgba(255, 75, 35, 0)');
      tail.addColorStop(0.52, 'rgba(255, 93, 37, 0.18)');
      tail.addColorStop(1, 'rgba(255, 174, 76, 0.72)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(-fireball.radius * 0.52, -fireball.radius * 0.35);
      ctx.quadraticCurveTo(-fireball.radius * 0.4, -fireball.radius * 2.45, 0, -fireball.radius * 3.1);
      ctx.quadraticCurveTo(fireball.radius * 0.4, -fireball.radius * 2.45, fireball.radius * 0.52, -fireball.radius * 0.35);
      ctx.closePath();
      ctx.fill();

      const glow = ctx.createRadialGradient(-fireball.radius * 0.28, -fireball.radius * 0.32, 1, 0, 0, fireball.radius * 1.6);
      glow.addColorStop(0, '#fff7be');
      glow.addColorStop(0.28, '#ffd16e');
      glow.addColorStop(0.62, '#ff762f');
      glow.addColorStop(1, 'rgba(255, 79, 35, 0)');
      ctx.shadowColor = '#ff7033';
      ctx.shadowBlur = fireball.radius * 1.25;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, fireball.radius * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = 'rgba(255, 255, 218, 0.9)';
      ctx.beginPath();
      ctx.arc(-fireball.radius * 0.2, -fireball.radius * 0.24, fireball.radius * 0.23, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawAsteroids() {
    for (const asteroid of asteroids) {
      if (asteroid.speed > 250) {
        const trailLength = Math.min(asteroid.speed * 0.11, 58);
        const tailX = asteroid.x - asteroid.velocityX * (trailLength / asteroid.speed);
        const tailY = asteroid.y - asteroid.velocityY * (trailLength / asteroid.speed);
        const trail = ctx.createLinearGradient(tailX, tailY, asteroid.x, asteroid.y);
        trail.addColorStop(0, `rgba(${asteroid.glowColor}, 0)`);
        trail.addColorStop(1, `rgba(${asteroid.glowColor}, 0.42)`);
        ctx.save();
        ctx.strokeStyle = trail;
        ctx.lineWidth = Math.max(1.5, asteroid.radius * 0.2);
        ctx.lineCap = 'round';
        ctx.shadowColor = `rgba(${asteroid.glowColor}, 0.48)`;
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(asteroid.x, asteroid.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(asteroid.x, asteroid.y);
      ctx.rotate(asteroid.rotation);

      const bodyPath = () => {
        ctx.beginPath();
        asteroid.points.forEach((point, index) => {
          if (index === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        });
        ctx.closePath();
      };

      // Cast a soft shadow beneath each rock, then light its rim with a faint hot glow.
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = Math.max(5, asteroid.radius * 0.55);
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = 'rgba(4, 8, 18, 0.95)';
      bodyPath();
      ctx.fill();
      ctx.restore();

      const rockGradient = ctx.createRadialGradient(
        -asteroid.radius * 0.32,
        -asteroid.radius * 0.38,
        asteroid.radius * 0.06,
        0,
        0,
        asteroid.radius * 1.18,
      );
      rockGradient.addColorStop(0, '#9ba6b8');
      rockGradient.addColorStop(0.28, '#647186');
      rockGradient.addColorStop(0.68, '#354258');
      rockGradient.addColorStop(1, '#171f31');

      ctx.shadowColor = `rgba(${asteroid.glowColor}, 0.62)`;
      ctx.shadowBlur = 7 + Math.min(asteroid.speed * 0.025, 9);
      ctx.fillStyle = rockGradient;
      ctx.strokeStyle = `rgba(${asteroid.glowColor}, 0.78)`;
      ctx.lineWidth = Math.max(1, asteroid.radius * 0.055);
      bodyPath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';

      // Rocky ridges catch light while the recessed craters stay dark at their centers.
      asteroid.craters.forEach((crater) => {
        const craterGradient = ctx.createRadialGradient(
          crater.x - crater.radius * 0.35,
          crater.y - crater.radius * 0.4,
          crater.radius * 0.08,
          crater.x,
          crater.y,
          crater.radius,
        );
        craterGradient.addColorStop(0, 'rgba(12, 19, 32, 0.92)');
        craterGradient.addColorStop(0.68, 'rgba(25, 34, 50, 0.88)');
        craterGradient.addColorStop(0.84, 'rgba(123, 139, 158, 0.75)');
        craterGradient.addColorStop(1, 'rgba(34, 44, 61, 0.4)');
        ctx.fillStyle = craterGradient;
        ctx.beginPath();
        ctx.arc(crater.x, crater.y, crater.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      // Small fissures add texture without obscuring the rock silhouette.
      if (asteroid.radius > 18) {
        ctx.strokeStyle = 'rgba(15, 23, 38, 0.58)';
        ctx.lineWidth = Math.max(0.7, asteroid.radius * 0.025);
        ctx.beginPath();
        ctx.moveTo(-asteroid.radius * 0.62, asteroid.radius * 0.08);
        ctx.lineTo(-asteroid.radius * 0.28, asteroid.radius * 0.02);
        ctx.lineTo(-asteroid.radius * 0.12, asteroid.radius * 0.2);
        ctx.lineTo(asteroid.radius * 0.12, asteroid.radius * 0.16);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawObstaclePlatforms() {
    const laneWidth = WIDTH / PLATFORM_LANES;

    for (const row of obstacleRows) {
      for (let lane = 0; lane < PLATFORM_LANES; lane += 1) {
        if (lane === row.gapLane) continue;

        const blockWidth = laneWidth - 8;
        const blockHeight = row.height;
        const centerX = lane * laneWidth + laneWidth / 2 + (row.offsetX || 0);
        ctx.save();
        ctx.translate(centerX, row.y);

        const platformGradient = ctx.createLinearGradient(0, -blockHeight / 2, 0, blockHeight / 2);
        platformGradient.addColorStop(0, '#9ab4d6');
        platformGradient.addColorStop(0.18, '#536d95');
        platformGradient.addColorStop(0.55, '#263a5b');
        platformGradient.addColorStop(1, '#101a31');

        ctx.shadowColor = 'rgba(95, 205, 255, 0.6)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = platformGradient;
        ctx.strokeStyle = 'rgba(162, 225, 255, 0.9)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-blockWidth / 2 + 7, -blockHeight / 2);
        ctx.lineTo(blockWidth / 2 - 7, -blockHeight / 2);
        ctx.lineTo(blockWidth / 2, -blockHeight / 2 + 7);
        ctx.lineTo(blockWidth / 2, blockHeight / 2 - 5);
        ctx.lineTo(blockWidth / 2 - 6, blockHeight / 2);
        ctx.lineTo(-blockWidth / 2 + 6, blockHeight / 2);
        ctx.lineTo(-blockWidth / 2, blockHeight / 2 - 5);
        ctx.lineTo(-blockWidth / 2, -blockHeight / 2 + 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = 'rgba(109, 228, 255, 0.92)';
        ctx.fillRect(-blockWidth / 2 + 12, -blockHeight / 2 + 3, blockWidth - 24, 2);
        ctx.fillStyle = 'rgba(8, 18, 38, 0.75)';
        ctx.fillRect(-blockWidth / 2 + 12, 1, blockWidth - 24, 3);
        ctx.fillStyle = 'rgba(255, 190, 113, 0.9)';
        ctx.fillRect(-blockWidth / 2 + 5, -2, 4, 4);
        ctx.fillRect(blockWidth / 2 - 9, -2, 4, 4);
        ctx.restore();
      }
    }
  }

  function drawCollectibles() {
    for (const collectible of collectibles) {
      const pulse = 0.88 + Math.sin(collectible.age * 6) * 0.12;
      const radius = collectible.radius * pulse;
      ctx.save();
      ctx.translate(collectible.x, collectible.y);

      // Rotating halo gives every pickup a bright, easy-to-spot silhouette.
      ctx.save();
      ctx.rotate(-collectible.age * 0.55);
      ctx.globalAlpha = 0.48 + Math.sin(collectible.age * 4) * 0.13;
      ctx.strokeStyle = collectible.color;
      ctx.lineWidth = 1.2;
      ctx.shadowColor = collectible.color;
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.55, radius * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      ctx.rotate(collectible.rotation);
      ctx.shadowColor = collectible.color;
      ctx.shadowBlur = 20;

      if (collectible.kind === 'star') {
        const starGradient = ctx.createLinearGradient(0, -radius, 0, radius);
        starGradient.addColorStop(0, '#fffde2');
        starGradient.addColorStop(0.45, collectible.color);
        starGradient.addColorStop(1, '#ffb84f');
        ctx.fillStyle = starGradient;
        ctx.strokeStyle = 'rgba(255, 255, 224, 0.95)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let point = 0; point < 10; point += 1) {
          const angle = -Math.PI / 2 + (point * Math.PI) / 5;
          const pointRadius = point % 2 === 0 ? radius : radius * 0.46;
          const x = Math.cos(angle) * pointRadius;
          const y = Math.sin(angle) * pointRadius;
          if (point === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (collectible.kind === 'coin') {
        const coinGradient = ctx.createRadialGradient(-radius * 0.3, -radius * 0.36, 1, 0, 0, radius);
        coinGradient.addColorStop(0, '#fff5bd');
        coinGradient.addColorStop(0.32, '#ffdb72');
        coinGradient.addColorStop(1, '#d78324');
        ctx.fillStyle = coinGradient;
        ctx.strokeStyle = '#fff0a1';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(145, 83, 22, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(0, 0, radius * 0.48, radius * 0.67, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff8cf';
        ctx.font = `bold ${Math.max(10, radius * 0.82)}px 'Space Grotesk', sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✦', 0, 1);
      } else if (collectible.kind === 'planet') {
        ctx.strokeStyle = 'rgba(231, 195, 255, 0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.45, radius * 0.48, -0.24, 0, Math.PI * 2); ctx.stroke();
        const planetGradient = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, 1, 0, 0, radius);
        planetGradient.addColorStop(0, '#fff0ff');
        planetGradient.addColorStop(0.3, '#d9a8ff');
        planetGradient.addColorStop(1, '#6549c4');
        ctx.fillStyle = planetGradient;
        ctx.beginPath(); ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(244, 216, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.45, radius * 0.48, -0.24, Math.PI, Math.PI * 2); ctx.stroke();
      } else {
        const gemGradient = ctx.createLinearGradient(-radius, -radius, radius, radius);
        gemGradient.addColorStop(0, '#f2ffff');
        gemGradient.addColorStop(0.3, collectible.color);
        gemGradient.addColorStop(1, collectible.kind === 'gem' ? '#158e86' : '#3270dc');
        ctx.fillStyle = gemGradient;
        ctx.strokeStyle = 'rgba(232, 255, 255, 0.95)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -radius);
        ctx.lineTo(radius * 0.78, -radius * 0.24);
        ctx.lineTo(radius * 0.58, radius * 0.58);
        ctx.lineTo(0, radius);
        ctx.lineTo(-radius * 0.58, radius * 0.58);
        ctx.lineTo(-radius * 0.78, -radius * 0.24);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath(); ctx.moveTo(0, -radius); ctx.lineTo(0, radius); ctx.moveTo(-radius * 0.78, -radius * 0.24); ctx.lineTo(radius * 0.78, -radius * 0.24); ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawCollectionEffects() {
    for (const ring of collectionRings) {
      const progress = 1 - ring.life / ring.maxLife;
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2.5 * (1 - progress) + 0.5;
      ctx.shadowColor = ring.color;
      ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(ring.x, ring.y, 6 + progress * 36, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    for (const particle of collectionParticles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = particle.glow || 10;
      if (particle.shape === 'diamond') {
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation || 0);
        const radius = particle.size * 1.15;
        ctx.beginPath();
        ctx.moveTo(0, -radius);
        ctx.lineTo(radius * 0.72, 0);
        ctx.lineTo(0, radius);
        ctx.lineTo(-radius * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const popup of scorePopups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, popup.life / popup.maxLife);
      ctx.fillStyle = '#fff4af';
      ctx.shadowColor = '#ffc75e';
      ctx.shadowBlur = 12;
      ctx.font = '700 17px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+5', popup.x, popup.y);
      ctx.restore();
    }
  }

  function drawCrashEffects() {
    if (state !== 'crashing') return;
    const progress = Math.min(crashElapsed / crashDuration, 1);

    if (progress < 0.28) {
      ctx.save();
      ctx.globalAlpha = (1 - progress / 0.28) * 0.2;
      ctx.fillStyle = '#d9faff';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.restore();
    }

    const fireballProgress = Math.min(progress / 0.42, 1);
    const fireballRadius = 12 + fireballProgress * 58;
    const fireballAlpha = Math.max(0, 1 - progress * 2.4);
    if (fireballAlpha > 0) {
      const fireball = ctx.createRadialGradient(
        crashOrigin.x,
        crashOrigin.y,
        0,
        crashOrigin.x,
        crashOrigin.y,
        fireballRadius,
      );
      fireball.addColorStop(0, `rgba(255, 255, 230, ${fireballAlpha})`);
      fireball.addColorStop(0.2, `rgba(255, 211, 125, ${fireballAlpha * 0.92})`);
      fireball.addColorStop(0.58, `rgba(255, 116, 82, ${fireballAlpha * 0.58})`);
      fireball.addColorStop(1, `rgba(${crashColor}, 0)`);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = fireball;
      ctx.beginPath();
      ctx.arc(crashOrigin.x, crashOrigin.y, fireballRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const easedRing = 1 - (1 - progress) * (1 - progress);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - progress) * 0.95;
    ctx.strokeStyle = `rgba(${crashColor}, 0.95)`;
    ctx.lineWidth = 4.5 * (1 - progress) + 0.5;
    ctx.shadowColor = `rgba(${crashColor}, 0.9)`;
    ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.arc(crashOrigin.x, crashOrigin.y, 10 + easedRing * 102, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    if (progress > 0.1) {
      const secondaryProgress = Math.min((progress - 0.1) / 0.9, 1);
      const secondaryEase = 1 - (1 - secondaryProgress) * (1 - secondaryProgress);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - secondaryProgress) * 0.78;
      ctx.strokeStyle = '#fff2c4';
      ctx.lineWidth = 2.8 * (1 - secondaryProgress) + 0.5;
      ctx.shadowColor = '#ffbd72';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(crashOrigin.x, crashOrigin.y, 6 + secondaryEase * 76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const particle of crashParticles) {
      const lifeRatio = Math.max(0, particle.life / particle.maxLife);
      const smoothAlpha = lifeRatio * (0.4 + 0.6 * lifeRatio);
      const scale = 0.45 + 0.55 * lifeRatio;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = smoothAlpha;
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.rotation);
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 16 * lifeRatio;
      if (particle.shape === 'diamond') {
        const radius = particle.size * 1.15 * scale;
        ctx.beginPath();
        ctx.moveTo(0, -radius);
        ctx.lineTo(radius * 0.72, 0);
        ctx.lineTo(0, radius);
        ctx.lineTo(-radius * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      } else if (particle.shape === 'spark') {
        const radius = Math.max(0.8, particle.size * 0.72 * scale);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const width = particle.size * scale;
        const height = width * 1.9;
        ctx.fillRect(-width / 2, -height / 2, width, height);
      }
      ctx.restore();
    }
  }

  function drawExhaustParticles() {
    for (const particle of exhaustParticles) {
      const progress = Math.max(0, particle.life / particle.maxLife);
      ctx.save();
      ctx.globalAlpha = progress * 0.78;
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 12 * progress;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function draw() {
    drawBackground();
    drawAsteroids();
    drawFireballs();
    drawObstaclePlatforms();
    drawCollectibles();
    drawCollectionEffects();
    drawExhaustParticles();
    drawRocket();
    drawCrashEffects();
  }

  function gameLoop(timestamp) {
    const delta = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.04) : 0;
    lastTime = timestamp;
    update(delta);
    draw();
    if (state === 'playing' || state === 'crashing') animationId = requestAnimationFrame(gameLoop);
  }

  startButton.addEventListener('click', startGame);
  soundButton.addEventListener('click', () => setSoundEnabled(!audioEnabled));
  pauseButton.addEventListener('click', togglePause);
  restartButton.addEventListener('click', restartGame);
  resumeButton.addEventListener('click', togglePause);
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
      applyTheme(button.dataset.theme);
    });
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) event.preventDefault();
    if (key === 'p' && (state === 'playing' || state === 'paused')) {
      togglePause();
      return;
    }
    if (state === 'paused') {
      if (key === 'Enter') togglePause();
      return;
    }
    if (state === 'countdown') return;
    keys.add(key);
    if (key === 'Enter' && state !== 'playing' && !instructionPanel.hidden) return;
    if (key === 'Enter' && state !== 'playing' && state !== 'crashing') startGame();
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
  });
  touchButtons.forEach((button) => {
    const direction = button.dataset.touchDirection;
    const release = (event) => {
      if (event) event.preventDefault();
      touchDirections.delete(direction);
      button.classList.remove('pressed');
      if (button.hasPointerCapture?.(event?.pointerId)) button.releasePointerCapture(event.pointerId);
    };

    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      touchDirections.add(direction);
      button.classList.add('pressed');
      try {
        button.setPointerCapture?.(event.pointerId);
      } catch {
        // Synthetic pointer events used by some browsers and test tools cannot be captured.
      }
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  });
  window.addEventListener('blur', () => {
    keys.clear();
    touchDirections.clear();
    touchButtons.forEach((button) => button.classList.remove('pressed'));
    setThrusterActive(false);
  });
  window.addEventListener('resize', resizeCanvas);

  bestScoreElement.textContent = formatScore(bestScore);
  applyTheme(loadTheme());
  updateSoundButton();
  resizeCanvas();
  draw();
})();

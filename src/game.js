(function () {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const messageEl = document.getElementById("message");
  const startButton = document.getElementById("startButton");
  const jumpButton = document.getElementById("jumpButton");
  const soundToggle = document.getElementById("soundToggle");

  const SHEET = {
    src: "assets/sumire/spritesheet.webp",
    cellW: 192,
    cellH: 208,
    states: {
      run: { row: 1, frames: 8, fps: 13 },
      jump: { row: 4, frames: 5, fps: 10 },
      fail: { row: 5, frames: 8, fps: 10 },
      wait: { row: 6, frames: 6, fps: 6 }
    }
  };

  const image = new Image();
  image.src = SHEET.src;

  const state = {
    mode: "loading",
    width: 960,
    height: 540,
    dpr: 1,
    lastTime: 0,
    time: 0,
    score: 0,
    best: Number(localStorage.getItem("sumire-best") || 0),
    speed: 330,
    spawnTimer: 0,
    sound: true,
    shake: 0
  };

  const player = {
    x: 118,
    y: 0,
    w: 118,
    h: 128,
    vy: 0,
    jumps: 0
  };

  const world = {
    obstacles: [],
    flowers: [],
    clouds: []
  };

  function resetDecor() {
    world.flowers = Array.from({ length: 34 }, (_, i) => ({
      x: i * 42 + Math.random() * 34,
      y: Math.random() * 22,
      color: i % 3 === 0 ? "#d9557a" : i % 3 === 1 ? "#d89b2b" : "#1c9a9b"
    }));
    world.clouds = Array.from({ length: 7 }, (_, i) => ({
      x: i * 190 + Math.random() * 80,
      y: 36 + Math.random() * 110,
      scale: 0.7 + Math.random() * 0.8,
      speed: 12 + Math.random() * 18
    }));
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(320, rect.width);
    state.height = Math.max(220, rect.height);
    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    player.y = Math.min(player.y || groundY() - player.h, groundY() - player.h);
  }

  function groundY() {
    return state.height - Math.max(68, state.height * 0.16);
  }

  function startGame() {
    state.mode = "running";
    state.time = 0;
    state.score = 0;
    state.speed = 330;
    state.spawnTimer = 0.7;
    state.shake = 0;
    player.y = groundY() - player.h;
    player.vy = 0;
    player.jumps = 0;
    world.obstacles = [];
    messageEl.classList.add("is-hidden");
    playTone(520, 0.06, "triangle");
  }

  function showMessage(text, buttonText) {
    messageEl.querySelector("p").textContent = text;
    startButton.textContent = buttonText;
    messageEl.classList.remove("is-hidden");
  }

  function jump() {
    if (state.mode === "loading") {
      return;
    }
    if (state.mode !== "running") {
      startGame();
      return;
    }
    if (player.jumps >= 2) {
      return;
    }
    player.vy = player.jumps === 0 ? -680 : -560;
    player.jumps += 1;
    playTone(player.jumps === 1 ? 660 : 840, 0.05, "sine");
  }

  function addObstacle() {
    const tall = Math.random() > 0.62;
    const w = tall ? 38 + Math.random() * 16 : 52 + Math.random() * 24;
    const h = tall ? 82 + Math.random() * 24 : 48 + Math.random() * 18;
    world.obstacles.push({
      x: state.width + 30,
      y: groundY() - h,
      w,
      h,
      hue: Math.random() > 0.5 ? "#4f7f50" : "#9a6b3e",
      passed: false
    });
  }

  function update(dt) {
    if (state.mode !== "running") {
      updateDecor(dt);
      return;
    }

    state.time += dt;
    state.speed = 330 + Math.min(260, state.time * 8);
    state.score += dt * state.speed * 0.035;
    state.spawnTimer -= dt;
    state.shake = Math.max(0, state.shake - dt * 18);

    if (state.spawnTimer <= 0) {
      addObstacle();
      state.spawnTimer = 0.94 + Math.random() * 0.52 - Math.min(0.28, state.time * 0.006);
    }

    player.vy += 1750 * dt;
    player.y += player.vy * dt;
    const floor = groundY() - player.h;
    if (player.y >= floor) {
      player.y = floor;
      player.vy = 0;
      player.jumps = 0;
    }

    for (const obstacle of world.obstacles) {
      obstacle.x -= state.speed * dt;
      if (!obstacle.passed && obstacle.x + obstacle.w < player.x) {
        obstacle.passed = true;
        state.score += 25;
        playTone(960, 0.035, "square", 0.04);
      }
    }
    world.obstacles = world.obstacles.filter((obstacle) => obstacle.x + obstacle.w > -80);

    const hitbox = {
      x: player.x + player.w * 0.27,
      y: player.y + player.h * 0.22,
      w: player.w * 0.46,
      h: player.h * 0.64
    };

    if (world.obstacles.some((obstacle) => intersects(hitbox, obstacle))) {
      gameOver();
    }

    updateDecor(dt);
    scoreEl.textContent = String(Math.floor(state.score));
  }

  function gameOver() {
    state.mode = "over";
    state.shake = 10;
    const rounded = Math.floor(state.score);
    if (rounded > state.best) {
      state.best = rounded;
      localStorage.setItem("sumire-best", String(state.best));
      bestEl.textContent = String(state.best);
    }
    showMessage(`スコア ${rounded}　もう一回？`, "リトライ");
    playTone(180, 0.16, "sawtooth", 0.06);
  }

  function updateDecor(dt) {
    for (const cloud of world.clouds) {
      cloud.x -= cloud.speed * dt;
      if (cloud.x < -150) {
        cloud.x = state.width + Math.random() * 140;
        cloud.y = 36 + Math.random() * 110;
      }
    }
  }

  function intersects(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function draw() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawBackground();
    drawObstacles();
    drawPlayer();
    ctx.restore();
  }

  function drawBackground() {
    const w = state.width;
    const h = state.height;
    const gy = groundY();
    const sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, "#93d8f2");
    sky.addColorStop(0.58, "#ffe9cd");
    sky.addColorStop(1, "#f9dca6");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (const cloud of world.clouds) {
      drawCloud(cloud.x, cloud.y, cloud.scale);
    }

    ctx.fillStyle = "#b7d879";
    drawHill(-70, gy + 6, w * 0.54, 112);
    ctx.fillStyle = "#6db86b";
    drawHill(w * 0.42, gy + 8, w * 0.62, 128);

    ctx.fillStyle = "#7caf58";
    ctx.fillRect(0, gy, w, h - gy);
    ctx.fillStyle = "#43663d";
    ctx.fillRect(0, gy, w, 6);
    ctx.fillStyle = "#f0dcad";
    ctx.fillRect(0, gy + 8, w, 13);

    const offset = (state.time * state.speed * 0.28) % 42;
    for (const flower of world.flowers) {
      const x = (flower.x - offset + w + 42) % (w + 42) - 21;
      ctx.fillStyle = flower.color;
      ctx.beginPath();
      ctx.arc(x, gy + 36 + flower.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#315d3b";
      ctx.fillRect(x - 0.7, gy + 39 + flower.y, 1.4, 9);
    }
  }

  function drawHill(x, y, w, h) {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y, w / 2, h, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  function drawCloud(x, y, s) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y - 9 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(x + 54 * s, y, 20 * s, 0, Math.PI * 2);
    ctx.rect(x, y, 58 * s, 18 * s);
    ctx.fill();
  }

  function drawObstacles() {
    for (const obstacle of world.obstacles) {
      ctx.fillStyle = "rgba(32, 32, 42, 0.2)";
      ctx.beginPath();
      ctx.ellipse(obstacle.x + obstacle.w / 2, groundY() + 5, obstacle.w * 0.6, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = obstacle.hue;
      roundRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 8);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      roundRect(obstacle.x + 7, obstacle.y + 8, Math.max(8, obstacle.w * 0.2), obstacle.h - 16, 5);
      ctx.fill();
    }
  }

  function drawPlayer() {
    const anim = currentAnimation();
    const frame = Math.floor(state.time * anim.fps) % anim.frames;
    const sx = frame * SHEET.cellW;
    const sy = anim.row * SHEET.cellH;
    ctx.fillStyle = "rgba(32, 32, 42, 0.2)";
    ctx.beginPath();
    ctx.ellipse(player.x + player.w / 2, groundY() + 6, player.w * 0.34, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(image, sx, sy, SHEET.cellW, SHEET.cellH, player.x, player.y, player.w, player.h);
  }

  function currentAnimation() {
    if (state.mode === "over") {
      return SHEET.states.fail;
    }
    if (state.mode === "ready") {
      return SHEET.states.wait;
    }
    if (player.jumps > 0 || player.y < groundY() - player.h - 2) {
      return SHEET.states.jump;
    }
    return SHEET.states.run;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function loop(now) {
    const dt = Math.min(0.033, (now - state.lastTime) / 1000 || 0);
    state.lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function playTone(freq, length, type, volume) {
    if (!state.sound || !window.AudioContext) {
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const audio = playTone.audio || new AudioCtx();
    playTone.audio = audio;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = volume || 0.05;
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + length);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + length);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (event) => {
    if (event.code === "Space" || event.code === "ArrowUp") {
      event.preventDefault();
      jump();
    }
  });
  canvas.addEventListener("pointerdown", jump);
  startButton.addEventListener("click", startGame);
  jumpButton.addEventListener("click", jump);
  soundToggle.addEventListener("click", () => {
    state.sound = !state.sound;
    soundToggle.classList.toggle("is-off", !state.sound);
  });

  bestEl.textContent = String(state.best);
  resetDecor();
  resize();

  image.addEventListener("load", () => {
    state.mode = "ready";
    player.y = groundY() - player.h;
    showMessage("Space / ↑ / タップでジャンプ", "スタート");
  });
  image.addEventListener("error", () => {
    showMessage("ペット画像を読み込めませんでした", "再読み込み");
  });

  requestAnimationFrame(loop);
})();

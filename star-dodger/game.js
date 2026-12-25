import { GAME_CONFIG } from "./config.js";

const TAU = Math.PI * 2;
const MOVE_KEYS = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"]);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const random = (min, max) => min + Math.random() * (max - min);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class StarDodger {
  constructor(canvas, { onUpdate = () => {}, onEnd = () => {}, onStateChange = () => {} } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    if (!this.ctx) throw new Error("這個瀏覽器無法使用 Canvas 2D。");
    this.callbacks = { onUpdate, onEnd, onStateChange };
    this.width = GAME_CONFIG.width;
    this.height = GAME_CONFIG.height;
    this._state = "ready";
    this.destroyed = false;
    this.keys = new Set();
    this.pointer = null;
    this.dragging = false;
    this.frameId = null;
    this.lastFrame = null;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.background = Array.from({ length: 105 }, () => ({
      x: random(0, this.width), y: random(0, this.height),
      radius: random(0.5, 1.5), opacity: random(0.18, 0.65),
    }));
    this.resetWorld();
    this.rocks = [this.makeRock(130, 140), this.makeRock(820, 210), this.makeRock(695, 65)];
    this.pickups = [this.makeStar(320, 240), this.makeStar(620, 365), this.makeStar(485, 120)];
    this.bindEvents();
    this.resize();
    this.emitUpdate();
  }

  get state() { return this._state; }

  resetWorld() {
    this.elapsed = 0;
    this.score = 0;
    this.stars = 0;
    this.shields = GAME_CONFIG.startingShields;
    this.player = { x: this.width / 2, y: this.height - 93, radius: 16, invulnerable: 0 };
    this.rocks = [];
    this.pickups = [];
    this.particles = [];
    this.rockTimer = 0.35;
    this.starTimer = 1.2;
    this.hudTimer = 0;
    this.shake = 0;
    this.pointer = null;
    this.keys.clear();
    this.lastFrame = null;
  }

  setState(state) {
    this._state = state;
    this.callbacks.onStateChange(state);
  }

  start() {
    if (this.destroyed) return;
    this.stopFrame();
    this.resetWorld();
    // 第一顆星放在航線前方，方便新玩家立即理解收集方式。
    this.pickups.push(this.makeStar(this.width / 2, this.height - 230));
    this.setState("running");
    this.canvas.focus({ preventScroll: true });
    this.emitUpdate();
    this.requestFrame();
  }

  pause() {
    if (this._state !== "running" || this.destroyed) return;
    this.stopFrame();
    this.keys.clear();
    this.pointer = null;
    this.dragging = false;
    this.setState("paused");
    this.render();
  }

  resume() {
    if (this._state !== "paused" || this.destroyed) return;
    this.lastFrame = null;
    this.setState("running");
    this.canvas.focus({ preventScroll: true });
    this.requestFrame();
  }

  togglePause() {
    if (this._state === "running") this.pause();
    else if (this._state === "paused") this.resume();
  }

  requestFrame() {
    if (this.frameId === null && !this.destroyed && this._state === "running") {
      this.frameId = requestAnimationFrame((now) => this.frame(now));
    }
  }

  stopFrame() {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.frameId = null;
  }

  frame(now) {
    this.frameId = null;
    if (this._state !== "running" || this.destroyed) return;
    // 視窗失去焦點會暫停；額外限制時間差，避免效能波動造成穿透碰撞。
    const dt = this.lastFrame === null ? 0 : Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;
    this.update(dt);
    this.render();
    this.requestFrame();
  }

  bindEvents() {
    this.onKeyDown = (event) => {
      if (!["running", "paused"].includes(this._state)) return;
      const focusedElement = document.activeElement;
      const canvasFocused = focusedElement === this.canvas;
      const gameControlFocused = ["start-button", "pause-button"].includes(focusedElement?.id);
      const key = event.key.toLowerCase();
      if ((key === "p" || key === "escape") && (canvasFocused || gameControlFocused)) {
        event.preventDefault();
        if (!event.repeat) this.togglePause();
      } else if (MOVE_KEYS.has(key) && canvasFocused) {
        event.preventDefault();
        if (this._state === "running") {
          this.keys.add(key);
          this.pointer = null;
        }
      }
    };
    this.onKeyUp = (event) => this.keys.delete(event.key.toLowerCase());
    this.onPointerDown = (event) => {
      if (this._state !== "running") return;
      event.preventDefault();
      this.canvas.focus({ preventScroll: true });
      this.dragging = true;
      this.canvas.setPointerCapture?.(event.pointerId);
      this.setPointer(event);
    };
    this.onPointerMove = (event) => {
      if (this._state !== "running" || (event.pointerType !== "mouse" && !this.dragging)) return;
      this.setPointer(event);
    };
    this.onPointerEnd = () => { this.dragging = false; };
    this.onPointerLeave = (event) => {
      if (event.pointerType === "mouse" && !this.dragging) this.pointer = null;
    };
    this.onBlur = () => this.pause();
    this.onVisibility = () => { if (document.hidden) this.pause(); };
    this.onResize = () => this.resize();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerEnd);
    this.canvas.addEventListener("pointercancel", this.onPointerEnd);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(this.onResize);
      this.observer.observe(this.canvas);
    } else {
      window.addEventListener("resize", this.onResize);
    }
  }

  setPointer(event) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.keys.clear();
    this.pointer = {
      x: (event.clientX - rect.left) / rect.width * this.width,
      y: (event.clientY - rect.top) / rect.height * this.height,
    };
  }

  resize() {
    if (this.destroyed) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const displayWidth = rect.width || this.width;
    const displayHeight = rect.height || this.height;
    const nextWidth = this.height * displayWidth / displayHeight;
    if (nextWidth !== this.width) {
      // 保持物件原本的大小；直向畫面只縮窄航道，避免太空船被拉長。
      const ratio = nextWidth / this.width;
      for (const object of [this.player, this.pointer, ...this.background, ...this.rocks, ...this.pickups, ...this.particles]) {
        if (object) object.x *= ratio;
      }
      this.width = nextWidth;
    }
    this.canvas.width = Math.max(1, Math.round(displayWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(displayHeight * dpr));
    this.render();
  }

  makeRock(x = random(35, this.width - 35), y = -65) {
    const radius = random(20, 37);
    const difficulty = this.elapsed / GAME_CONFIG.durationSeconds;
    return {
      x, y, radius,
      speed: random(105, 175) + difficulty * 105,
      drift: random(-22, 22), rotation: random(0, TAU), spin: random(-0.45, 0.45),
      shape: Array.from({ length: 9 }, () => random(0.8, 1.08)),
    };
  }

  makeStar(x = random(48, this.width - 48), y = -30) {
    return { x, y, radius: 13, speed: random(95, 125), phase: random(0, TAU) };
  }

  update(dt) {
    this.elapsed = Math.min(GAME_CONFIG.durationSeconds, this.elapsed + dt);
    this.player.invulnerable = Math.max(0, this.player.invulnerable - dt);
    this.shake = Math.max(0, this.shake - dt);
    const right = this.keys.has("arrowright") || this.keys.has("d");
    const left = this.keys.has("arrowleft") || this.keys.has("a");
    const down = this.keys.has("arrowdown") || this.keys.has("s");
    const up = this.keys.has("arrowup") || this.keys.has("w");
    let dx = Number(right) - Number(left);
    let dy = Number(down) - Number(up);
    const magnitude = Math.hypot(dx, dy);
    if (magnitude > 0) {
      dx /= magnitude;
      dy /= magnitude;
      this.player.x += dx * GAME_CONFIG.playerSpeed * dt;
      this.player.y += dy * GAME_CONFIG.playerSpeed * dt;
    } else if (this.pointer) {
      const deltaX = this.pointer.x - this.player.x;
      const deltaY = this.pointer.y - this.player.y;
      const length = Math.hypot(deltaX, deltaY);
      const travel = Math.min(length, GAME_CONFIG.playerSpeed * 1.5 * dt);
      if (length > 0) {
        this.player.x += deltaX / length * travel;
        this.player.y += deltaY / length * travel;
      }
    }
    this.player.x = clamp(this.player.x, 26, this.width - 26);
    this.player.y = clamp(this.player.y, 34, this.height - 28);

    const difficulty = this.elapsed / GAME_CONFIG.durationSeconds;
    this.rockTimer -= dt;
    this.starTimer -= dt;
    if (this.rockTimer <= 0) {
      this.rocks.push(this.makeRock());
      // 手機航道較窄，適度延長隕石間隔，維持可閃避的空間。
      const laneDensity = Math.max(1, Math.sqrt(GAME_CONFIG.width / this.width));
      this.rockTimer = (random(0.62, 0.95) - difficulty * 0.3) * laneDensity;
    }
    if (this.starTimer <= 0) {
      this.pickups.push(this.makeStar());
      this.starTimer = random(0.85, 1.4);
    }

    for (const rock of this.rocks) {
      rock.y += rock.speed * dt;
      rock.x += rock.drift * dt;
      rock.rotation += rock.spin * dt;
      if (this.player.invulnerable === 0 && distance(this.player, rock) < this.player.radius + rock.radius * 0.78) {
        rock.hit = true;
        this.shields -= 1;
        this.player.invulnerable = GAME_CONFIG.invulnerabilitySeconds;
        this.shake = this.reducedMotion ? 0 : 0.2;
        this.burst(this.player.x, this.player.y, "#ff9468", 18);
      }
    }
    for (const star of this.pickups) {
      star.y += star.speed * dt;
      if (distance(this.player, star) < this.player.radius + star.radius + 5) {
        star.hit = true;
        this.stars += 1;
        this.burst(star.x, star.y, "#ffdf8a", 12);
      }
    }
    this.rocks = this.rocks.filter((rock) => !rock.hit && rock.y < this.height + 90);
    this.pickups = this.pickups.filter((star) => !star.hit && star.y < this.height + 40);
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
    this.score = Math.floor(this.elapsed * GAME_CONFIG.survivalPointsPerSecond) + this.stars * GAME_CONFIG.starPoints;
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.emitUpdate();
      this.hudTimer = 0.08;
    }
    if (this.shields <= 0) this.finish("shields");
    else if (this.elapsed >= GAME_CONFIG.durationSeconds) this.finish("time");
  }

  burst(x, y, color, count) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i += 1) {
      const angle = random(0, TAU);
      const speed = random(40, 160);
      this.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color, life: 0.55 });
    }
  }

  emitUpdate() {
    this.callbacks.onUpdate({
      score: this.score, shields: this.shields,
      secondsLeft: Math.ceil(Math.max(0, GAME_CONFIG.durationSeconds - this.elapsed)),
      stars: this.stars, elapsed: this.elapsed,
    });
  }

  finish(reason) {
    if (this._state !== "running") return;
    this.stopFrame();
    this.keys.clear();
    this.pointer = null;
    this.setState("over");
    this.emitUpdate();
    this.callbacks.onEnd({ score: this.score, stars: this.stars, reason });
  }

  render() {
    const ctx = this.ctx;
    ctx.setTransform(this.canvas.width / this.width, 0, 0, this.canvas.height / this.height, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.drawBackground(ctx);
    ctx.save();
    if (this.shake > 0) ctx.translate(random(-4, 4), random(-3, 3));
    for (const star of this.pickups) this.drawStar(ctx, star);
    for (const rock of this.rocks) this.drawRock(ctx, rock);
    this.drawPlayer(ctx);
    for (const particle of this.particles) {
      ctx.globalAlpha = clamp(particle.life / 0.55, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - 1.5, particle.y - 1.5, 3, 3);
    }
    ctx.restore();
  }

  drawBackground(ctx) {
    const bg = ctx.createLinearGradient(0, 0, this.width, this.height);
    bg.addColorStop(0, "#09151e");
    bg.addColorStop(0.5, "#0a1721");
    bg.addColorStop(1, "#10272d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.width, this.height);
    const hazeX = this.width * 0.79;
    const hazeY = this.height * 0.73;
    const haze = ctx.createRadialGradient(hazeX, hazeY, 0, hazeX, hazeY, this.height * 0.73);
    haze.addColorStop(0, "rgba(48, 150, 139, 0.105)");
    haze.addColorStop(1, "rgba(48, 150, 139, 0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.strokeStyle = "rgba(122, 191, 183, 0.045)";
    ctx.lineWidth = 1;
    for (let x = 0; x < this.width; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.height); ctx.stroke();
    }
    for (let y = 0; y < this.height; y += 60) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.width, y); ctx.stroke();
    }
    for (const star of this.background) {
      const y = this.reducedMotion ? star.y : (star.y + this.elapsed * (5 + star.radius * 5)) % this.height;
      ctx.fillStyle = `rgba(198, 230, 225, ${star.opacity})`;
      ctx.beginPath(); ctx.arc(star.x, y, star.radius, 0, TAU); ctx.fill();
    }
    // 遠方的行星與軌道，只是背景，不參與碰撞。
    const planetX = this.width + this.height / 15;
    const planetY = this.height * 1.133;
    const planetRadius = this.height * 0.483;
    ctx.strokeStyle = "rgba(116, 211, 195, 0.09)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(planetX, planetY, planetRadius, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(planetX, planetY, planetRadius + 20, 0, TAU); ctx.stroke();
    ctx.fillStyle = "rgba(91, 174, 161, 0.025)";
    ctx.beginPath(); ctx.arc(planetX, planetY, planetRadius, 0, TAU); ctx.fill();
  }

  drawStar(ctx, star) {
    ctx.save();
    ctx.translate(star.x, star.y);
    const pulse = this.reducedMotion ? 1 : 1 + Math.sin(this.elapsed * 4 + star.phase) * 0.08;
    ctx.scale(pulse, pulse);
    ctx.shadowColor = "#ffd873";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#ffe39b";
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = -Math.PI / 2 + i * Math.PI / 4;
      const radius = i % 2 === 0 ? 14 : 5;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 225, 151, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 23, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  drawRock(ctx, rock) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    if (!this.reducedMotion) {
      const tail = ctx.createLinearGradient(0, -rock.radius * 3.2, 0, 0);
      tail.addColorStop(0, "rgba(231, 125, 78, 0)");
      tail.addColorStop(1, "rgba(231, 125, 78, 0.2)");
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(0, -rock.radius * 3.2);
      ctx.lineTo(rock.radius * 0.72, 0);
      ctx.lineTo(-rock.radius * 0.72, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.rotate(rock.rotation);
    const fill = ctx.createLinearGradient(-rock.radius, -rock.radius, rock.radius, rock.radius);
    fill.addColorStop(0, "#846455");
    fill.addColorStop(0.55, "#51403a");
    fill.addColorStop(1, "#302f32");
    ctx.fillStyle = fill;
    ctx.strokeStyle = "#b88361";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < rock.shape.length; i += 1) {
      const angle = i / rock.shape.length * TAU;
      const radius = rock.radius * rock.shape[i];
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(20, 24, 28, 0.32)";
    for (const [x, y, radius] of [[-0.28, -0.26, 0.24], [0.34, 0.08, 0.16], [-0.12, 0.44, 0.12]]) {
      ctx.beginPath(); ctx.arc(x * rock.radius, y * rock.radius, radius * rock.radius, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawPlayer(ctx) {
    const player = this.player;
    ctx.save();
    ctx.translate(player.x, player.y);
    if (player.invulnerable > 0) {
      ctx.globalAlpha = this.reducedMotion ? 0.7 : (Math.floor(player.invulnerable * 10) % 2 === 0 ? 0.45 : 1);
      ctx.strokeStyle = "rgba(127, 246, 219, 0.6)";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.stroke();
    }
    const flameSize = this._state === "running" && !this.reducedMotion ? 17 + Math.sin(this.elapsed * 30) * 5 : 15;
    const flame = ctx.createLinearGradient(0, 15, 0, 15 + flameSize);
    flame.addColorStop(0, "#c8fff2");
    flame.addColorStop(0.35, "#59e3c2");
    flame.addColorStop(1, "rgba(71, 223, 186, 0)");
    ctx.fillStyle = flame;
    ctx.beginPath(); ctx.moveTo(-7, 14); ctx.lineTo(0, 15 + flameSize); ctx.lineTo(7, 14); ctx.closePath(); ctx.fill();
    ctx.shadowColor = "rgba(100, 242, 208, 0.45)";
    ctx.shadowBlur = 15;
    ctx.fillStyle = "#79e8c9";
    ctx.strokeStyle = "#c1ffe8";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -27); ctx.lineTo(22, 18); ctx.lineTo(8, 13);
    ctx.lineTo(0, 18); ctx.lineTo(-8, 13); ctx.lineTo(-22, 18); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#123d42";
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(6, 2); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(11, 67, 61, 0.55)";
    ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, 14); ctx.stroke();
    ctx.restore();
  }

  destroy() {
    this.stopFrame();
    this.destroyed = true;
    this.observer?.disconnect();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerEnd);
    this.canvas.removeEventListener("pointercancel", this.onPointerEnd);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.keys.clear();
  }
}

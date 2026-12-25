import test from 'node:test';
import assert from 'node:assert/strict';
import { StarDodger } from '../game.js';
import { GAME_CONFIG } from '../config.js';

// 不啟動瀏覽器或計時器：測試使用真正的引擎，僅替換繪圖與輸入環境。
class FakeTarget {
  listeners = new Map();

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
  }

  removeEventListener(type, listener) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type, values = {}) {
    const event = {
      type, target: this, currentTarget: this, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      ...values,
    };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    return event;
  }

  listenerCount() {
    return [...this.listeners.values()].reduce((count, listeners) => count + listeners.size, 0);
  }
}

function fixture(t, { start = true } = {}) {
  const savedGlobals = new Map();
  const setGlobal = (key, value) => {
    savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  const document = Object.assign(new FakeTarget(), { activeElement: null, hidden: false });
  const window = Object.assign(new FakeTarget(), {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
  });
  const frames = new Map();
  let nextFrame = 0;
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      return () => {};
    },
  });
  const rect = { left: 0, top: 0, width: 960, height: 600 };
  const captured = new Set();
  const canvas = Object.assign(new FakeTarget(), {
    id: 'game', width: 960, height: 600,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ ...rect }),
    focus: () => { document.activeElement = canvas; },
    setPointerCapture: (id) => captured.add(id),
    hasPointerCapture: (id) => captured.has(id),
    releasePointerCapture: (id) => captured.delete(id),
  });
  let observer;
  setGlobal('document', document);
  setGlobal('window', window);
  setGlobal('ResizeObserver', class {
    constructor(callback) { this.callback = callback; observer = this; }
    observe() {}
    disconnect() { this.disconnected = true; }
  });
  setGlobal('requestAnimationFrame', (callback) => {
    const id = ++nextFrame;
    frames.set(id, callback);
    return id;
  });
  setGlobal('cancelAnimationFrame', (id) => frames.delete(id));

  const updates = [];
  const endings = [];
  const game = new StarDodger(canvas, {
    onUpdate: (value) => updates.push(value),
    onEnd: (value) => endings.push(value),
  });
  t.after(() => {
    game.destroy();
    for (const [key, descriptor] of savedGlobals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  if (start) game.start();
  game.rocks = [];
  game.pickups = [];
  game.rockTimer = Infinity;
  game.starTimer = Infinity;
  return { game, canvas, window, document, rect, frames, updates, endings, get observer() { return observer; } };
}

function advance(game, seconds) {
  for (let remaining = seconds; remaining > 1e-9; remaining -= 0.01) {
    game.update(Math.min(0.01, remaining));
  }
}

function rock(game, x, y, radius = 20) {
  return { ...game.makeRock(x, y), radius, speed: 0, drift: 0, spin: 0 };
}

function bullet(x, y) {
  return { x, y, previousX: x, previousY: y, radius: 3, length: 18 };
}

function space(window, type = 'keydown') {
  return window.dispatch(type, { key: ' ', code: 'Space', repeat: false });
}

test('待機、暫停與結束時無法開火，重新開始會清空射擊狀態', (t) => {
  const { game } = fixture(t, { start: false });
  game.setFiring(true);
  assert.equal(game.firing, false);
  game.start();
  game.setFiring(true);
  advance(game, 0.01);
  assert.equal(game.shotsFired, 1);
  game.pause();
  const pausedElapsed = game.elapsed;
  const pausedBulletY = game.bullets[0].y;
  game.update(0.5);
  assert.equal(game.elapsed, pausedElapsed);
  assert.equal(game.bullets[0].y, pausedBulletY);
  game.setFiring(true);
  assert.equal(game.firing, false);
  game.resume();
  advance(game, 0.2);
  assert.equal(game.shotsFired, 1, '暫停前按住射擊不應在繼續時卡住');
  game.finish('time');
  game.setFiring(true);
  assert.equal(game.firing, false);
  game.start();
  assert.equal(game.shotsFired, 0);
  assert.equal(game.destroyedRocks, 0);
  assert.equal(game.bullets.length, 0);
  assert.equal(game.firing, false);
});

test('按住射擊依冷卻時間連射，放開後停止', (t) => {
  const { game } = fixture(t);
  game.setFiring(true);
  advance(game, 0.01);
  assert.equal(game.shotsFired, 1);
  advance(game, GAME_CONFIG.fireIntervalSeconds / 2);
  assert.equal(game.shotsFired, 1);
  advance(game, GAME_CONFIG.fireIntervalSeconds / 2 + 0.01);
  assert.equal(game.shotsFired, 2);
  game.setFiring(false);
  advance(game, 0.5);
  assert.equal(game.shotsFired, 2);
});

test('鍵盤、滑鼠與射擊按鈕各自放開，不會取消其他來源', (t) => {
  const { game } = fixture(t);
  game.setFiring(true, 'keyboard');
  game.setFiring(true, 'mouse');
  game.setFiring(true, 'ui');
  game.setFiring(false, 'keyboard');
  assert.equal(game.firing, true);
  game.setFiring(false, 'mouse');
  assert.equal(game.firing, true);
  advance(game, 0.01);
  assert.equal(game.shotsFired, 1);
  game.setFiring(false, 'ui');
  assert.equal(game.firing, false);
});

test('空白鍵只在遊戲焦點中射擊，並阻止頁面捲動', (t) => {
  const { game, canvas, document, window } = fixture(t);
  canvas.focus();
  assert.equal(space(window).defaultPrevented, true);
  assert.equal(game.firing, true);
  space(window, 'keyup');
  assert.equal(game.firing, false);
  document.activeElement = { id: 'fire-button' };
  assert.equal(space(window).defaultPrevented, true);
  assert.equal(game.firing, true);
  space(window, 'keyup');
  document.activeElement = { id: 'unrelated-input' };
  assert.equal(space(window).defaultPrevented, false);
  assert.equal(game.firing, false);
});

test('滑鼠左鍵可以連射，觸控拖曳不會自動開火', (t) => {
  const { game, canvas } = fixture(t);
  const pointer = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: 350, clientY: 450 };
  canvas.dispatch('pointerdown', pointer);
  assert.equal(game.firing, true);
  canvas.dispatch('pointerup', { ...pointer, buttons: 0 });
  assert.equal(game.firing, false);
  canvas.dispatch('pointerdown', { ...pointer, pointerId: 2, pointerType: 'touch' });
  assert.equal(game.firing, false);
  assert.ok(game.pointer, '觸控移動仍可設定目標座標');
  canvas.dispatch('pointerup', { ...pointer, pointerId: 2, pointerType: 'touch', buttons: 0 });
});

test('多指操作時，射擊按鈕與移動手指的放開、取消及捕捉獨立', (t) => {
  const { game, canvas, window } = fixture(t);
  const movementFinger = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 350, clientY: 450 };
  const fireFinger = { ...movementFinger, pointerId: 2, isPrimary: false };
  canvas.dispatch('pointerdown', movementFinger);
  game.setFiring(true, 'ui');
  window.dispatch('pointerup', fireFinger);
  assert.equal(game.dragging, true, '另一手放開射擊按鈕，不應取消正在移動的手指');
  assert.equal(game.firing, true);

  canvas.dispatch('pointerup', movementFinger);
  canvas.dispatch('lostpointercapture', movementFinger);
  assert.equal(game.dragging, false);
  assert.equal(game.firing, true, '正常結束移動手勢，不應取消仍按住的射擊按鈕');

  game.setFiring(true, 'keyboard');
  for (const ending of ['pointercancel', 'lostpointercapture']) {
    canvas.dispatch('pointerdown', movementFinger);
    assert.equal(game.dragging, true);
    canvas.dispatch(ending, movementFinger);
    assert.equal(game.dragging, false, `${ending} 應清除該移動手勢`);
    assert.equal(game.fireSources.has('ui'), true);
    assert.equal(game.fireSources.has('keyboard'), true);
  }
  game.setFiring(false, 'ui');
  assert.equal(game.firing, true, '移動取消後，獨立的空白鍵仍可維持射擊');
  game.setFiring(false, 'keyboard');
  assert.equal(game.firing, false);
});

test('命中隕石加分，兩顆子彈不會對同一顆隕石重複計分', (t) => {
  const { game } = fixture(t);
  game.player.x = 700;
  game.rocks = [rock(game, 200, 180)];
  game.bullets = [bullet(200, 220), bullet(200, 220)];
  game.update(0.05);
  assert.equal(game.destroyedRocks, 1);
  assert.equal(game.score, GAME_CONFIG.rockPoints);
  assert.equal(game.rocks.length, 0);
  assert.equal(game.bullets.length, 1);
  game.update(0.05);
  assert.equal(game.destroyedRocks, 1);
  assert.equal(game.score, GAME_CONFIG.rockPoints);
});

test('一顆子彈只能擊破一顆隕石，高速跨越仍會命中', (t) => {
  const { game } = fixture(t);
  game.player.x = 700;
  game.rocks = [rock(game, 200, 220, 12), rock(game, 200, 160, 12)];
  game.bullets = [bullet(200, 400)];
  game.update(0.5);
  assert.equal(game.destroyedRocks, 1);
  assert.equal(game.rocks.length, 1);
  assert.equal(game.bullets.length, 0);
});

test('碰撞使用相對運動，可擊中橫向穿越彈道的隕石', (t) => {
  const { game } = fixture(t);
  game.player.x = 700;
  game.rocks = [{ ...rock(game, 150, 210, 10), drift: 400 }];
  game.bullets = [bullet(200, 300)];
  game.update(0.25);
  assert.equal(game.destroyedRocks, 1);
});

test('子彈不會摧毀星星，離開畫面後會移除', (t) => {
  const { game } = fixture(t);
  game.player.x = 700;
  game.pickups = [{ ...game.makeStar(200, 200), speed: 0 }];
  game.bullets = [bullet(200, 250), bullet(400, 5)];
  game.update(0.1);
  assert.equal(game.pickups.length, 1);
  assert.equal(game.stars, 0);
  assert.equal(game.destroyedRocks, 0);
  assert.equal(game.bullets.length, 1);
});

test('同一幀先擊破隕石，不會再讓已摧毀的隕石傷害玩家', (t) => {
  const { game } = fixture(t);
  game.player.x = 300;
  game.player.y = 450;
  game.rocks = [rock(game, 300, 450, 25)];
  game.bullets = [bullet(300, 480)];
  game.update(0.02);
  assert.equal(game.destroyedRocks, 1);
  assert.equal(game.shields, GAME_CONFIG.startingShields);
});

test('切換桌面與手機比例時，子彈座標縮放且尺寸不變', (t) => {
  const { game, rect } = fixture(t);
  game.bullets = [bullet(300, 250)];
  rect.width = 480;
  game.resize();
  assert.equal(game.width, 480);
  assert.equal(game.bullets[0].x, 150);
  assert.equal(game.bullets[0].previousX, 150);
  assert.equal(game.bullets[0].y, 250);
  assert.equal(game.bullets[0].radius, 3);
  rect.width = 960;
  game.resize();
  assert.equal(game.bullets[0].x, 300);
  assert.equal(game.bullets[0].previousX, 300);
});

test('滑鼠失去捕捉會清除該來源，切分頁、失焦與銷毀會停止全部射擊', (t) => {
  const f = fixture(t);
  const { game, canvas, window, document } = f;
  space(window);
  canvas.dispatch('blur');
  assert.equal(game.firing, false);
  canvas.dispatch('pointerdown', { pointerType: 'mouse', pointerId: 1, isPrimary: true, button: 0, buttons: 1, clientX: 350, clientY: 450 });
  canvas.dispatch('lostpointercapture', { pointerType: 'mouse', pointerId: 1 });
  assert.equal(game.firing, false);
  game.setFiring(true);
  game.setFiring(true, 'keyboard');
  document.hidden = true;
  document.dispatch('visibilitychange');
  assert.equal(game.state, 'paused');
  assert.equal(game.firing, false);
  document.hidden = false;
  game.resume();
  game.setFiring(true);
  game.setFiring(true, 'keyboard');
  window.dispatch('blur');
  assert.equal(game.state, 'paused');
  assert.equal(game.firing, false);
  game.resume();
  game.setFiring(true);
  advance(game, 0.01);
  const firedBeforeEnd = game.shotsFired;
  game.finish('time');
  assert.ok(firedBeforeEnd > 0);
  assert.equal(f.endings.at(-1).shotsFired, firedBeforeEnd);
  assert.equal(f.endings.at(-1).destroyedRocks, 0);
  assert.equal(f.updates.at(-1).firing, false);
  game.destroy();
  assert.equal(game.firing, false);
  assert.equal(window.listenerCount(), 0);
  assert.equal(document.listenerCount(), 0);
  assert.equal(canvas.listenerCount(), 0);
  assert.equal(f.frames.size, 0);
  assert.equal(f.observer.disconnected, true);
});

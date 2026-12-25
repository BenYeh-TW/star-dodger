import { GAME_CONFIG } from './config.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'orbit-arcade.star-dodger.best.v1';
let best = 0;
try {
  const saved = Number(localStorage.getItem(storageKey));
  if (Number.isFinite(saved) && saved >= 0) best = Math.floor(saved);
} catch {
  // 私密瀏覽或停用儲存時，這次開啟仍可正常遊玩。
}

let game;
const formatScore = (score) => String(Math.floor(score)).padStart(4, '0');
const formatTime = (seconds) => {
  const remaining = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
};

$('game-heading').firstChild.textContent = GAME_CONFIG.title;
document.title = `${GAME_CONFIG.title} · Star Dodger`;
$('best-score').textContent = formatScore(best);
$('star-points').textContent = `+${GAME_CONFIG.starPoints}`;
$('timer').textContent = formatTime(GAME_CONFIG.durationSeconds);
$('mission-copy').textContent = `在 ${GAME_CONFIG.durationSeconds} 秒內盡可能收集星星。保持移動，小心迎面而來的隕石！`;
$('overlay-description').innerHTML = `${GAME_CONFIG.durationSeconds} 秒的星際冒險。<br />帶上好奇心，平安把星光帶回來。`;

function updateShields(count) {
  $('shield-display').replaceChildren(...Array.from({ length: GAME_CONFIG.startingShields }, (_, index) => {
    const cell = document.createElement('span');
    if (index >= count) cell.className = 'lost';
    return cell;
  }));
  $('shield-display').setAttribute('aria-label', `剩餘 ${count} 格護盾`);
  $('shield-text').textContent = `${count} / ${GAME_CONFIG.startingShields} SHIELDS`;
}

let previousShields = GAME_CONFIG.startingShields;
updateShields(previousShields);

function updateHUD({ score, shields, secondsLeft, stars }) {
  $('score').textContent = formatScore(score);
  $('timer').textContent = formatTime(secondsLeft);
  $('timer').style.color = secondsLeft <= 10 ? '#f4ca78' : '';
  $('star-count').textContent = String(stars).padStart(2, '0');
  if (shields !== previousShields) {
    updateShields(shields);
    if (shields < previousShields) $('announcer').textContent = `碰撞！剩餘 ${shields} 格護盾。`;
    previousShields = shields;
  }
}

function changeState(state) {
  const overlay = $('overlay');
  $('flight-status').textContent = { ready: 'STANDBY', running: 'IN FLIGHT', paused: 'PAUSED', over: 'MISSION ENDED' }[state];
  $('pause-button').disabled = state === 'ready' || state === 'over';
  $('pause-label').textContent = state === 'paused' ? '繼續' : '暫停';
  $('pause-icon').textContent = state === 'paused' ? '▷' : 'Ⅱ';
  $('pause-button').setAttribute('aria-label', state === 'paused' ? '繼續遊戲，快捷鍵 P' : '暫停遊戲，快捷鍵 P');
  overlay.hidden = state === 'running';
  overlay.classList.toggle('is-paused', state === 'paused');
  overlay.classList.toggle('is-over', state === 'over');
  if (state === 'running') {
    $('announcer').textContent = '飛行開始。使用方向鍵、WASD、滑鼠或觸控移動。';
  } else if (state === 'paused') {
    $('overlay-kicker').textContent = 'TAKE A BREATHER.';
    $('overlay-title').textContent = '星光會等你。';
    $('overlay-description').textContent = '目前進度已保留，準備好再繼續。';
    $('result').hidden = true;
    $('start-label').textContent = '繼續飛行';
    $('overlay-hint').textContent = '按 P / Esc / Enter 繼續';
    $('announcer').textContent = '遊戲已暫停。';
  }
}

function showResults({ score, stars, reason }) {
  const finalScore = Math.floor(score);
  const record = finalScore > best;
  if (record) {
    best = finalScore;
    try { localStorage.setItem(storageKey, String(best)); } catch { /* 儲存失敗不影響遊戲。 */ }
    $('best-score').textContent = formatScore(best);
  }
  $('overlay-kicker').textContent = reason === 'time' ? 'MISSION COMPLETE.' : 'EVERY FLIGHT IS A NEW START.';
  $('overlay-title').textContent = reason === 'time' ? '星光，平安抵達。' : '再出發一次吧！';
  $('overlay-description').textContent = reason === 'time' ? '你完成了這趟旅程。下一趟，飛得更漂亮。' : '護盾耗盡，冒險暫告一段落。每一次飛行都會更熟練。';
  $('result').hidden = false;
  $('result-score').textContent = formatScore(finalScore);
  $('result-detail').textContent = `收集了 ${stars} 顆星星 · 最佳紀錄 ${formatScore(best)}`;
  $('record-badge').hidden = !record;
  $('start-label').textContent = '再飛一次';
  $('overlay-hint').textContent = '按 Enter 重新出發';
  $('announcer').textContent = `任務結束，得分 ${finalScore}，收集 ${stars} 顆星星。${record ? '創下新的最佳紀錄！' : ''}`;
  // 結束後把鍵盤焦點交還可操作的按鈕。
  $('start-button').focus({ preventScroll: true });
}

async function initialize() {
  try {
    const { StarDodger } = await import('./game.js');
    game = new StarDodger($('game'), { onUpdate: updateHUD, onStateChange: changeState, onEnd: showResults });
    $('start-button').addEventListener('click', () => {
      if (game.state === 'paused') game.resume();
      else game.start();
      $('game').focus({ preventScroll: true });
    });
    $('pause-button').addEventListener('click', () => {
      game.togglePause();
      if (game.state === 'running') $('game').focus({ preventScroll: true });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.repeat || event.target.closest('button, a, input, textarea, select')) return;
      if (game.state === 'running') return;
      event.preventDefault();
      $('start-button').click();
    });
  } catch (error) {
    $('load-error').hidden = false;
    $('start-button').disabled = true;
    console.error('Star Dodger could not initialize:', error);
  }
}

initialize();

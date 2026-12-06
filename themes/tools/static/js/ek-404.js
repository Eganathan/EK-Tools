// The game on the 404 page: a small Snake. It never starts by itself. Arrow keys or WASD steer, space or P pauses, a swipe or the
// on-screen buttons work on a phone. Colours come from the site's theme, so it follows light and dark.
(() => {
  const root = document.querySelector('[data-ek-game]'); if (!root) return;
  const N = 16, CELL = 20, SIZE = N * CELL, TICK = 125;
  root.innerHTML = `<div class="ek-game-bar"><span>Score <b data-score>0</b></span><span>Best <b data-best>0</b></span><button type="button" class="ek-btn ek-btn-sm" data-start>Start</button></div>`
    + `<canvas width="${SIZE}" height="${SIZE}" tabindex="0" role="img" aria-label="Snake game board. Press Start, then steer with the arrow keys or swipe."></canvas>`
    + `<p class="ek-game-status" role="status" data-status>Press Start to play.</p>`
    + `<div class="ek-game-pad" aria-label="Steering buttons"><button type="button" class="ek-btn ek-btn-icon" data-dir="up" aria-label="Up">▲</button><button type="button" class="ek-btn ek-btn-icon" data-dir="left" aria-label="Left">◀</button><button type="button" class="ek-btn ek-btn-icon" data-dir="down" aria-label="Down">▼</button><button type="button" class="ek-btn ek-btn-icon" data-dir="right" aria-label="Right">▶</button></div>`
    + `<p class="ek-game-hint">Arrow keys or WASD to steer, space to pause. Catch the pages, and do not hit the wall or yourself.</p>`;
  const canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d'), status = root.querySelector('[data-status]');
  const scoreEl = root.querySelector('[data-score]'), bestEl = root.querySelector('[data-best]'), startBtn = root.querySelector('[data-start]');
  const KEY = 'ek-404-best'; let best = 0;
  try { best = Number(localStorage.getItem(KEY)) || 0; } catch { /* storage blocked */ }
  bestEl.textContent = best;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  let snake, dir, queue, food, score, timer = null, state = 'idle'; // idle | playing | paused | over
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
  const place = () => { let c; do { c = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } while (snake.some(s => s[0] === c[0] && s[1] === c[1])); return c; };
  const say = text => { status.textContent = text; };
  function reset() { snake = [[8, 8], [7, 8], [6, 8]]; dir = 'right'; queue = []; score = 0; scoreEl.textContent = 0; food = place(); }
  function draw() {
    const bg = css('--ek-bg'), line = css('--ek-border'), accent = css('--ek-accent'), ok = css('--ek-ok'), text = css('--ek-text');
    ctx.clearRect(0, 0, SIZE, SIZE); ctx.fillStyle = bg; ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = line; ctx.globalAlpha = .35; ctx.lineWidth = 1;
    for (let i = 1; i < N; i++) { ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, SIZE); ctx.moveTo(0, i * CELL); ctx.lineTo(SIZE, i * CELL); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // the food is a small page with a folded corner
    const [fx, fy] = food, x = fx * CELL + 4, y = fy * CELL + 3, w = CELL - 8, h = CELL - 6;
    ctx.fillStyle = text; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w - 5, y); ctx.lineTo(x + w, y + 5); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(x + w - 5, y); ctx.lineTo(x + w - 5, y + 5); ctx.lineTo(x + w, y + 5); ctx.closePath(); ctx.fill();
    snake.forEach(([sx, sy], i) => { ctx.fillStyle = i === 0 ? ok : accent; ctx.globalAlpha = i === 0 ? 1 : Math.max(.45, 1 - i * .03); const r = 5; const px = sx * CELL + 1, py = sy * CELL + 1, s = CELL - 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px, py, s, s, r) : ctx.rect(px, py, s, s); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (state !== 'playing') { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, SIZE, SIZE); ctx.fillStyle = '#fff'; ctx.font = '700 22px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(state === 'over' ? 'Game over' : state === 'paused' ? 'Paused' : '404', SIZE / 2, SIZE * 0.3); }
  }
  function tick() {
    if (queue.length) { const next = queue.shift(); const [a, b] = DIRS[next], [c, d] = DIRS[dir]; if (a + c !== 0 || b + d !== 0) dir = next; }
    const [dx, dy] = DIRS[dir], head = [snake[0][0] + dx, snake[0][1] + dy];
    const eats = head[0] === food[0] && head[1] === food[1];
    const body = eats ? snake : snake.slice(0, -1);
    if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || body.some(s => s[0] === head[0] && s[1] === head[1])) return finish();
    snake.unshift(head);
    if (eats) { score++; scoreEl.textContent = score; if (snake.length >= N * N) return finish(true); food = place(); } else snake.pop();
    draw();
  }
  function finish(won) {
    clearInterval(timer); timer = null; state = 'over';
    if (score > best) { best = score; bestEl.textContent = best; try { localStorage.setItem(KEY, String(best)); } catch { /* storage blocked */ } }
    say(`${won ? 'You filled the board. ' : 'Game over. '}Score ${score}. Press Start to play again.`); startBtn.textContent = 'Play again'; draw();
  }
  function start() { reset(); state = 'playing'; clearInterval(timer); timer = setInterval(tick, TICK); startBtn.textContent = 'Restart'; say('Playing.'); draw(); canvas.focus({ preventScroll: true }); }
  function pause() { if (state === 'playing') { clearInterval(timer); timer = null; state = 'paused'; say('Paused. Press space to continue.'); draw(); } else if (state === 'paused') { state = 'playing'; timer = setInterval(tick, TICK); say('Playing.'); draw(); } }
  const steer = d => { if (state === 'idle' || state === 'over') return; if (state === 'paused') pause(); if (queue.length < 2) queue.push(d); };
  startBtn.addEventListener('click', start);
  root.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => steer(b.dataset.dir)));
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  canvas.addEventListener('keydown', event => {
    if (KEYS[event.key]) { event.preventDefault(); steer(KEYS[event.key]); }
    else if (event.key === ' ' || event.key === 'p' || event.key === 'P') { event.preventDefault(); if (state === 'idle' || state === 'over') start(); else pause(); }
    else if (event.key === 'Enter' && (state === 'idle' || state === 'over')) { event.preventDefault(); start(); }
  });
  let touch = null;
  canvas.addEventListener('touchstart', event => { touch = event.touches[0]; }, { passive: true });
  canvas.addEventListener('touchend', event => {
    if (!touch) return; const t = event.changedTouches[0], dx = t.clientX - touch.clientX, dy = t.clientY - touch.clientY; touch = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { if (state === 'idle' || state === 'over') start(); return; }
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pause(); });
  canvas.addEventListener('blur', () => { if (state === 'playing') pause(); });
  reset(); draw();
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();

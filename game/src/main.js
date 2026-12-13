// Gearhaven boot and game loop: canvas scaling, floor flow, the hooks the
// input layer calls, and the ?shot= staging used for the entry screenshots.

import { newRun, startFloor, updateWorld, walkTo, firePulse, setBanner, setToast, FLOORS } from './world.js';
import { drawGame, VIEW, MAZE_RECT, mazeGeometry } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, playEvent, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';
import { dailySeed } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

let run = newRun(params.get('seed') || `gearhaven-${Math.floor(Math.random() * 1e9)}`);
let state = startFloor(run, 0);
state.mode = 'title';
state.banner = '';

if (shotName) {
  state = stageShot(shotName);
  run = state.run;
}

function announce(message) {
  if (status) status.textContent = message;
}

function beginRun(seedText, daily = false) {
  run = newRun(seedText);
  run.daily = daily;
  state = startFloor(run, 0);
  announce(`Floor 1, ${FLOORS[0].name}. Find the brass winding key.`);
}

function nextFloor() {
  const next = state.floorIndex + 1;
  const hearts = Math.min(5, run.hearts + 1);
  state = startFloor(run, next);
  run.hearts = hearts;
  announce(`Floor ${next + 1}, ${FLOORS[next].name}.`);
}

const input = createInput(canvas, {
  onFirstGesture: ensureAudio,
  onPulse() {
    if (firePulse(state)) announce('Chime pulse rings out.');
  },
  onConfirm() {
    if (state.mode === 'title') {
      state.mode = 'play';
      setBanner(state, `Floor 1 · ${state.floor.name} — find the winding key!`, 4);
    } else if (state.mode === 'cleared') nextFloor();
    else if (state.mode === 'victory') beginRun(`gearhaven-${Math.floor(Math.random() * 1e9)}`);
    else if (state.mode === 'over') beginRun(run.seedText, run.daily);
  },
  onPause() {
    if (state.mode === 'play') state.mode = 'paused';
    else if (state.mode === 'paused' || state.mode === 'help') state.mode = 'play';
  },
  onHelp() {
    if (state.mode === 'play' || state.mode === 'title') state.mode = 'help';
    else if (state.mode === 'help') state.mode = 'play';
  },
  onRestart() {
    if (state.mode === 'over' || state.mode === 'victory') beginRun(run.seedText, run.daily);
    else {
      const floorIndex = state.floorIndex;
      run.hearts = Math.max(3, run.hearts);
      state = startFloor(run, floorIndex);
      setToast(state, 'Floor rewound. The key hides anew.');
    }
  },
  onMute() {
    setMuted(!isMuted());
    setToast(state, isMuted() ? 'Sound off.' : 'Sound on.');
  },
  onRush() {
    run.rush = !run.rush;
    setToast(state, run.rush ? 'Clockwork Rush: double cogs, spring drains fast!' : 'Clockwork Rush off.');
    if (run.rush) setBanner(state, 'CLOCKWORK RUSH · DOUBLE COGS!', 3);
  },
  onDaily() {
    beginRun(dailySeed(), true);
    setBanner(state, 'Daily seed — same toyworks for everyone today!', 4);
  },
  onScope() {
    state.scopeFull = !state.scopeFull;
  },
  onPointer(nx, ny) {
    if (state.mode === 'title') { state.mode = 'play'; return; }
    if (state.mode === 'cleared') { nextFloor(); return; }
    if (state.mode !== 'play') return;
    const px = nx * VIEW.w;
    const py = ny * VIEW.h;
    if (px < MAZE_RECT.x || px > MAZE_RECT.x + MAZE_RECT.w || py < MAZE_RECT.y || py > MAZE_RECT.y + MAZE_RECT.h) return;
    const geo = mazeGeometry(state);
    walkTo(state, Math.floor((px - geo.x) / geo.cs), Math.floor((py - geo.y) / geo.cs));
  },
});

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.width = Math.round(VIEW.w * scale * (window.devicePixelRatio || 1));
  canvas.height = Math.round(VIEW.h * scale * (window.devicePixelRatio || 1));
  canvas.style.width = `${Math.round(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.round(VIEW.h * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!shotName) {
    updateWorld(state, input, dt);
    for (const event of state.events) playEvent(event);
  }
  const scaleX = canvas.width / VIEW.w;
  const scaleY = canvas.height / VIEW.h;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  drawGame(ctx, state, nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

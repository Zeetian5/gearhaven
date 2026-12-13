// The toyworks itself: eight factory floors, the wind-up mouse you steer,
// the Grand Regulator and its tin sentries, and every rule that turns a maze
// into a run — winding key, gear gate, cogs, springs, badges and the clock.

import { generateMaze, distanceField, findPath, circleHitsWall, mazeToTiles } from './maze.js';
import { makeRng, hashSeed } from './random.js';

export const FLOORS = [
  { name: 'Assembly Floor', cols: 27, rows: 21, sentries: 2, par: 105,
    palette: { wall: '#e4572e', wallHi: '#ffb199', floorA: '#fdf3d8', floorB: '#f7e3b0', trim: '#0f766e', glow: '#f4b942' } },
  { name: 'Paint Shop', cols: 29, rows: 23, sentries: 3, par: 125,
    palette: { wall: '#d6336c', wallHi: '#ffa8c5', floorA: '#fff0f6', floorB: '#ffd6e7', trim: '#1971c2', glow: '#ffd43b' } },
  { name: 'Ribbon Gallery', cols: 31, rows: 23, sentries: 3, par: 140,
    palette: { wall: '#0ca678', wallHi: '#96f2d7', floorA: '#e6fcf5', floorB: '#c3fae8', trim: '#e8590c', glow: '#fab005' } },
  { name: 'Spring Vault', cols: 33, rows: 25, sentries: 4, par: 160,
    palette: { wall: '#7048e8', wallHi: '#d0bfff', floorA: '#f3f0ff', floorB: '#e5dbff', trim: '#f08c00', glow: '#ffd43b' } },
  { name: 'The Gearworks', cols: 37, rows: 29, sentries: 4, par: 215,
    palette: { wall: '#e8590c', wallHi: '#ffc078', floorA: '#fff4e0', floorB: '#ffe3b3', trim: '#0b7285', glow: '#ffd43b' } },
  { name: 'Music-Box Hall', cols: 39, rows: 29, sentries: 5, par: 235,
    palette: { wall: '#1971c2', wallHi: '#a5d8ff', floorA: '#e7f5ff', floorB: '#d0ebff', trim: '#d6336c', glow: '#ffe066' } },
  { name: 'Pendulum Tower', cols: 41, rows: 31, sentries: 5, par: 260,
    palette: { wall: '#a61e4d', wallHi: '#faa2c1', floorA: '#fff5f5', floorB: '#ffe3e3', trim: '#2b8a3e', glow: '#ffd43b' } },
  { name: "Regulator's Roost", cols: 43, rows: 31, sentries: 6, par: 300,
    palette: { wall: '#5f3dc4', wallHi: '#b197fc', floorA: '#f8f0fc', floorB: '#e5dbff', trim: '#e67700', glow: '#ffe066' } },
];

export const BADGE_DEFS = [
  { id: 'windkey', label: 'WINDKEY' },
  { id: 'geargate', label: 'GEAR GATE' },
  { id: 'escape', label: 'ESCAPE' },
  { id: 'springs', label: 'SPRING ×3' },
  { id: 'chart', label: 'CHART 75%' },
  { id: 'regulator', label: 'REGULATOR' },
];

export function newRun(seedText) {
  return {
    seedText,
    floorIndex: 0,
    score: 0,
    hearts: 3,
    badges: new Set(),
    totalTime: 0,
    totalSteps: 0,
    rush: false,
    daily: false,
    best: null,
  };
}

function scatter(rng, cells, count, taken) {
  const pool = rng.shuffle(cells.filter((c) => !taken.has(c.y * 1000 + c.x)));
  const out = [];
  for (const cell of pool) {
    if (out.length >= count) break;
    if (out.some((o) => Math.abs(o.x - cell.x) + Math.abs(o.y - cell.y) < 3)) continue;
    out.push(cell);
    taken.add(cell.y * 1000 + cell.x);
  }
  for (const cell of pool) {
    if (out.length >= count) break;
    if (!out.includes(cell)) { out.push(cell); taken.add(cell.y * 1000 + cell.x); }
  }
  return out;
}

export function startFloor(run, floorIndex) {
  const floor = FLOORS[floorIndex];
  const rng = makeRng(hashSeed(`${run.seedText}:floor:${floorIndex}`));
  const maze = generateMaze(floor.cols, floor.rows, rng, 0.2);
  const start = { x: 0, y: floor.rows - 1 };
  const fromStart = distanceField(maze, start.x, start.y);
  const all = [];
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) all.push({ x, y, d: fromStart[y * floor.cols + x] });
  }
  // The delivery chute sits far from the start; the winding key hides in a
  // different far corner so the run always crosses the floor twice.
  const interior = all.filter((c) => c.x >= 2 && c.y >= 2 && c.x < floor.cols - 2 && c.y < floor.rows - 2);
  const far = interior.slice().sort((a, b) => b.d - a.d);
  const exit = far[0];
  const keyCell = far.find((c) => Math.abs(c.x - exit.x) + Math.abs(c.y - exit.y) > floor.cols * 0.55) || far[10];
  const taken = new Set([start.y * 1000 + start.x, exit.y * 1000 + exit.x, keyCell.y * 1000 + keyCell.x]);
  const mid = all.filter((c) => c.d > 4);
  const cogs = scatter(rng, mid, 30, taken).map((c) => ({ ...c, got: false }));
  const springs = scatter(rng, all.filter((c) => c.d > floor.cols * 0.5), 3, taken).map((c) => ({ ...c, got: false }));
  const hearts = scatter(rng, mid, 2, taken).map((c) => ({ ...c, got: false }));
  const cranks = scatter(rng, mid, 3, taken).map((c) => ({ ...c }));
  const sentryCells = scatter(rng, all.filter((c) => c.d > floor.cols * 0.6), floor.sentries, taken);
  const bossCell = far.find((c) => Math.abs(c.x - exit.x) + Math.abs(c.y - exit.y) > 6 && !taken.has(c.y * 1000 + c.x)) || far[5];

  const state = {
    run,
    floorIndex,
    floor,
    maze,
    tiles: mazeToTiles(maze),
    mode: 'play', // title | play | paused | help | cleared | over | victory
    time: 0,
    steps: 0,
    stepCarry: 0,
    player: {
      x: start.x + 0.5, y: start.y + 0.5, angle: -Math.PI / 2, speed: 0,
      invuln: 0, dashing: false, path: null, walkPhase: 0,
    },
    start,
    exit: { x: exit.x, y: exit.y, open: false },
    key: { x: keyCell.x, y: keyCell.y, held: false, got: false },
    cogs, springs, hearts, cranks,
    cogsGot: 0,
    springsGot: 0,
    wind: 86,
    boss: makeHunter(bossCell.x, bossCell.y, true, floorIndex),
    sentries: sentryCells.map((c) => makeHunter(c.x, c.y, false, floorIndex)),
    explored: new Uint8Array(floor.cols * floor.rows),
    charted: 0,
    banner: '',
    bannerUntil: 0,
    toast: '',
    toastUntil: 0,
    pulse: null,
    pulseCooldown: 0,
    particles: [],
    floaters: [],
    shake: 0,
    scopeFull: false,
    clearStats: null,
    tickSecond: -1,
    events: [],
  };
  revealAround(state, state.player.x, state.player.y, 5.5);
  setBanner(state, `Floor ${floorIndex + 1} · ${floor.name} — find the winding key!`, 4);
  return state;
}

function makeHunter(cx, cy, isBoss, floorIndex) {
  return {
    x: cx + 0.5, y: cy + 0.5, cellX: cx, cellY: cy,
    boss: isBoss,
    speed: (isBoss ? 2.55 : 2.05) + floorIndex * 0.09,
    path: null, repath: Math.random() * 0.4, stunned: 0, angle: Math.PI / 2,
    wobble: Math.random() * Math.PI * 2,
  };
}

export function setBanner(state, text, seconds = 3.5) {
  state.banner = text;
  state.bannerUntil = state.time + seconds;
}

export function setToast(state, text, seconds = 2.6) {
  state.toast = text;
  state.toastUntil = state.time + seconds;
}

export function revealAround(state, px, py, radius) {
  const { cols, rows } = state.maze;
  let changed = false;
  for (let y = Math.max(0, Math.floor(py - radius)); y <= Math.min(rows - 1, Math.floor(py + radius)); y++) {
    for (let x = Math.max(0, Math.floor(px - radius)); x <= Math.min(cols - 1, Math.floor(px + radius)); x++) {
      const dx = x + 0.5 - px;
      const dy = y + 0.5 - py;
      if (dx * dx + dy * dy <= radius * radius && !state.explored[y * cols + x]) {
        state.explored[y * cols + x] = 1;
        changed = true;
      }
    }
  }
  if (changed) {
    let count = 0;
    for (const v of state.explored) count += v;
    state.charted = count / state.explored.length;
    if (state.charted >= 0.75) awardBadge(state, 'chart');
  }
}

export function awardBadge(state, id) {
  if (state.run.badges.has(id)) return;
  state.run.badges.add(id);
  state.run.score += 25;
  const def = BADGE_DEFS.find((b) => b.id === id);
  setToast(state, `Badge earned: ${def ? def.label : id}  +25`);
  state.events.push({ type: 'badge', id });
}

export function objectiveText(state) {
  if (state.mode === 'cleared') return 'Floor cleared — ride the chute up!';
  if (!state.key.got) return 'Find the brass winding key!';
  if (!state.exit.open) return 'Winding key in hand — open the gear gate!';
  return 'Gate open — reach the ESCAPE chute!';
}

function burst(state, x, y, colour, count = 14, speed = 2.4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.55 + Math.random() * 0.5, age: 0, colour, size: 0.05 + Math.random() * 0.07,
    });
  }
}

function floater(state, x, y, text, colour = '#7c4a03') {
  state.floaters.push({ x, y, text, colour, age: 0, life: 1.15 });
}

export function firePulse(state) {
  if (state.mode !== 'play' || state.pulseCooldown > 0) return false;
  state.pulseCooldown = 8;
  state.pulse = { x: state.player.x, y: state.player.y, age: 0 };
  revealAround(state, state.player.x, state.player.y, 9);
  let stunnedAny = false;
  for (const hunter of [state.boss, ...state.sentries]) {
    const d = Math.hypot(hunter.x - state.player.x, hunter.y - state.player.y);
    if (d < 6.5) {
      hunter.stunned = Math.max(hunter.stunned, hunter.boss ? 2.6 : 3.6);
      hunter.path = null;
      stunnedAny = true;
      burst(state, hunter.x, hunter.y, '#ffd43b', 10, 1.8);
      if (hunter.boss) awardBadge(state, 'regulator');
    }
  }
  setToast(state, stunnedAny ? 'Chime pulse! Hunters stunned, plan charted.' : 'Chime pulse charts the floor.');
  state.events.push({ type: 'pulse' });
  return true;
}

function movePlayer(state, input, dt) {
  const p = state.player;
  let mx = input.x;
  let my = input.y;
  if ((mx || my) && p.path) p.path = null;
  if (!mx && !my && p.path && p.path.length) {
    const target = p.path[0];
    const dx = target.x + 0.5 - p.x;
    const dy = target.y + 0.5 - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.09) p.path.shift();
    else { mx = dx / d; my = dy / d; }
    if (!p.path.length) p.path = null;
  }
  const len = Math.hypot(mx, my);
  p.dashing = false;
  if (!len) { p.speed = 0; return; }
  mx /= len; my /= len;
  const wantDash = input.dash && state.wind > 1;
  const windFactor = state.wind <= 0 ? 0.52 : 1;
  const speed = 5.35 * windFactor * (wantDash ? 1.85 : 1);
  p.dashing = wantDash;
  if (wantDash) state.wind = Math.max(0, state.wind - dt * 16);
  const radius = 0.31;
  const nx = p.x + mx * speed * dt;
  if (!circleHitsWall(state.maze, nx, p.y, radius)) {
    state.stepCarry += Math.abs(nx - p.x);
    p.x = nx;
  }
  const ny = p.y + my * speed * dt;
  if (!circleHitsWall(state.maze, p.x, ny, radius)) {
    state.stepCarry += Math.abs(ny - p.y);
    p.y = ny;
  }
  p.speed = speed;
  p.angle = Math.atan2(my, mx);
  p.walkPhase += dt * speed * 2.6;
  while (state.stepCarry >= 1) {
    state.stepCarry -= 1;
    state.steps += 1;
    state.run.totalSteps += 1;
  }
  if (p.dashing && Math.random() < 0.55) {
    state.particles.push({
      x: p.x - mx * 0.3, y: p.y - my * 0.3, vx: -mx * 0.7, vy: -my * 0.7,
      life: 0.4, age: 0, colour: '#ffe8a3', size: 0.09,
    });
  }
}

function moveHunter(state, hunter, dt) {
  if (hunter.stunned > 0) { hunter.stunned -= dt; return; }
  hunter.repath -= dt;
  const pcx = Math.floor(state.player.x);
  const pcy = Math.floor(state.player.y);
  if (hunter.repath <= 0 || !hunter.path || !hunter.path.length) {
    hunter.repath = hunter.boss ? 0.55 : 0.8;
    const path = findPath(state.maze, Math.floor(hunter.x), Math.floor(hunter.y), pcx, pcy);
    hunter.path = path ? path.slice(1) : null;
  }
  if (!hunter.path || !hunter.path.length) return;
  const target = hunter.path[0];
  const dx = target.x + 0.5 - hunter.x;
  const dy = target.y + 0.5 - hunter.y;
  const d = Math.hypot(dx, dy);
  const step = hunter.speed * dt;
  if (d <= step) {
    hunter.x = target.x + 0.5;
    hunter.y = target.y + 0.5;
    hunter.path.shift();
  } else {
    hunter.x += (dx / d) * step;
    hunter.y += (dy / d) * step;
    hunter.angle = Math.atan2(dy, dx);
  }
  hunter.wobble += dt * 6;
}

function collect(state) {
  const p = state.player;
  const near = (item, r = 0.55) => Math.hypot(item.x + 0.5 - p.x, item.y + 0.5 - p.y) < r;
  for (const cog of state.cogs) {
    if (!cog.got && near(cog)) {
      cog.got = true;
      state.cogsGot += 1;
      const value = state.run.rush ? 20 : 10;
      state.run.score += value;
      floater(state, cog.x + 0.5, cog.y + 0.2, `+${value}`);
      burst(state, cog.x + 0.5, cog.y + 0.5, '#f4b942', 7, 1.6);
      state.events.push({ type: 'cog', n: state.cogsGot });
    }
  }
  for (const spring of state.springs) {
    if (!spring.got && near(spring, 0.6)) {
      spring.got = true;
      state.springsGot += 1;
      state.run.score += 50;
      state.wind = Math.min(100, state.wind + 34);
      floater(state, spring.x + 0.5, spring.y + 0.2, 'SPRING +50', '#0b7285');
      burst(state, spring.x + 0.5, spring.y + 0.5, '#3bc9db', 16, 2.2);
      if (state.springsGot >= 3) awardBadge(state, 'springs');
      state.events.push({ type: 'spring' });
    }
  }
  for (const heart of state.hearts) {
    if (!heart.got && near(heart, 0.6) && state.run.hearts < 5) {
      heart.got = true;
      state.run.hearts += 1;
      floater(state, heart.x + 0.5, heart.y + 0.2, '+HEART', '#d6336c');
      burst(state, heart.x + 0.5, heart.y + 0.5, '#ff8fab', 12, 1.9);
      state.events.push({ type: 'heart' });
    }
  }
  for (const crank of state.cranks) {
    if (near(crank, 0.62) && state.wind < 99) {
      state.wind = Math.min(100, state.wind + 55);
      setToast(state, 'Crank station: spring wound tight!');
      burst(state, crank.x + 0.5, crank.y + 0.5, '#ffe066', 12, 1.7);
      state.events.push({ type: 'crank' });
    }
  }
  if (!state.key.got && near(state.key, 0.62)) {
    state.key.got = true;
    state.key.held = true;
    state.run.score += 100;
    awardBadge(state, 'windkey');
    setBanner(state, 'Brass winding key in hand — open the gear gate!');
    burst(state, p.x, p.y, '#ffd43b', 22, 2.6);
    state.events.push({ type: 'key' });
  }
  const exitDist = Math.hypot(state.exit.x + 0.5 - p.x, state.exit.y + 0.5 - p.y);
  if (!state.exit.open && state.key.held && exitDist < 1.15) {
    state.exit.open = true;
    state.key.held = false;
    state.run.score += 75;
    awardBadge(state, 'geargate');
    setBanner(state, 'The gear gate grinds open — ESCAPE!');
    burst(state, state.exit.x + 0.5, state.exit.y + 0.5, '#69db7c', 26, 2.8);
    state.events.push({ type: 'gate' });
  }
  if (state.exit.open && exitDist < 0.52) clearFloor(state);
}

export function clearFloor(state) {
  if (state.mode !== 'play') return;
  const parBonus = Math.max(0, Math.round((state.floor.par - state.time) * 2));
  const heartBonus = state.run.hearts * 40;
  const cogBonus = state.cogsGot * 5;
  const chartBonus = Math.round(state.charted * 100);
  const total = 200 + parBonus + heartBonus + cogBonus + chartBonus;
  state.run.score += total;
  awardBadge(state, 'escape');
  state.clearStats = { parBonus, heartBonus, cogBonus, chartBonus, total };
  state.mode = state.floorIndex >= FLOORS.length - 1 ? 'victory' : 'cleared';
  burst(state, state.player.x, state.player.y, '#ffd43b', 42, 3.4);
  burst(state, state.player.x, state.player.y, '#ff8fab', 30, 2.6);
  state.events.push({ type: 'clear' });
}

function hurtCheck(state) {
  const p = state.player;
  if (p.invuln > 0) return;
  for (const hunter of [state.boss, ...state.sentries]) {
    if (hunter.stunned > 0) continue;
    const reach = hunter.boss ? 0.72 : 0.58;
    if (Math.hypot(hunter.x - p.x, hunter.y - p.y) < reach) {
      state.run.hearts -= 1;
      p.invuln = 1.6;
      state.shake = 0.45;
      burst(state, p.x, p.y, '#ff6b6b', 18, 2.4);
      state.events.push({ type: 'hurt' });
      if (state.run.hearts <= 0) {
        state.mode = 'over';
        setBanner(state, 'Your spring ran down…', 5);
      } else {
        setToast(state, hunter.boss ? 'The Grand Regulator clipped you!' : 'A tin sentry bumped you!');
      }
      return;
    }
  }
}

export function updateWorld(state, input, dt) {
  state.events.length = 0;
  for (const particle of state.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.92;
    particle.vy *= 0.92;
  }
  state.particles = state.particles.filter((pt) => pt.age < pt.life);
  for (const f of state.floaters) { f.age += dt; f.y -= dt * 0.55; }
  state.floaters = state.floaters.filter((f) => f.age < f.life);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
  if (state.mode !== 'play') return;

  state.time += dt;
  state.run.totalTime += dt;
  state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
  if (state.pulse) {
    state.pulse.age += dt;
    if (state.pulse.age > 0.9) state.pulse = null;
  }
  state.wind = Math.max(0, state.wind - dt * (state.run.rush ? 2.6 : 1.55));
  if (state.player.invuln > 0) state.player.invuln -= dt;

  movePlayer(state, input, dt);
  revealAround(state, state.player.x, state.player.y, 5.5);
  moveHunter(state, state.boss, dt);
  for (const sentry of state.sentries) moveHunter(state, sentry, dt);
  collect(state);
  hurtCheck(state);

  const bossDist = Math.hypot(state.boss.x - state.player.x, state.boss.y - state.player.y);
  if (bossDist < 5 && state.time > state.bannerUntil && state.key.got && !state.exit.open) {
    setBanner(state, 'The Grand Regulator guards the gear gate!', 3);
  }
  const second = Math.floor(state.time);
  if (second !== state.tickSecond) {
    state.tickSecond = second;
    state.events.push({ type: 'tick', second });
  }
}

export function walkTo(state, cellX, cellY) {
  const path = findPath(
    state.maze,
    Math.floor(state.player.x), Math.floor(state.player.y),
    Math.max(0, Math.min(state.maze.cols - 1, cellX)),
    Math.max(0, Math.min(state.maze.rows - 1, cellY)),
  );
  if (path) state.player.path = path.slice(1);
  return Boolean(path);
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

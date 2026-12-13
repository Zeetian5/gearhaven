// Screenshot staging: each shot is a real run of the game, driven by an
// autopilot that walks the corridors with the same movement, collection and
// charting rules a player gets — then posed for the camera at the good moment.

import { newRun, startFloor, updateWorld, walkTo, firePulse, setBanner, awardBadge } from './world.js';
import { findPath } from './maze.js';
import { castRay } from './render.js';

const IDLE = { x: 0, y: 0, dash: false };

function driveTo(state, cellX, cellY, maxSeconds = 90) {
  if (!walkTo(state, cellX, cellY)) return false;
  let t = 0;
  while (state.player.path && state.player.path.length && t < maxSeconds && state.mode === 'play') {
    // The camera run is a demonstration, not a death: keep the mouse wound
    // and unhurt while it tours the floor collecting for the shot.
    state.wind = Math.max(state.wind, 62);
    state.player.invuln = Math.max(state.player.invuln, 0.5);
    updateWorld(state, IDLE, 1 / 30);
    t += 1 / 30;
  }
  return true;
}

function nearestFirst(state, items, count) {
  const pool = items.filter((i) => !i.got);
  const chosen = [];
  let from = { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
  while (chosen.length < count && pool.length) {
    let best = null;
    let bestLen = Infinity;
    for (const item of pool) {
      const path = findPath(state.maze, from.x, from.y, item.x, item.y);
      const len = path ? path.length : Infinity;
      if (len < bestLen) { bestLen = len; best = item; }
    }
    if (!best) break;
    chosen.push(best);
    pool.splice(pool.indexOf(best), 1);
    from = { x: best.x, y: best.y };
  }
  return chosen;
}

function tour(state, targets) {
  for (const target of targets) {
    if (state.mode !== 'play') break;
    driveTo(state, target.x, target.y);
  }
}

function poseBossNear(state, cellsAway = 2) {
  // Bring the Regulator into frame beside the mouse, facing the camera run.
  const px = Math.floor(state.player.x);
  const py = Math.floor(state.player.y);
  const spots = [
    { x: px - cellsAway, y: py + 2 }, { x: px - cellsAway, y: py - 2 },
    { x: px + cellsAway, y: py + 2 }, { x: px, y: py + cellsAway },
    { x: px - cellsAway, y: py }, { x: px + cellsAway, y: py },
  ].filter((s) => s.x > 1 && s.y > 1 && s.x < state.maze.cols - 2 && s.y < state.maze.rows - 2);
  const spot = spots[0] || { x: px, y: py };
  state.boss.x = spot.x + 0.5;
  state.boss.y = spot.y + 0.5;
  state.boss.path = null;
  state.boss.stunned = 0;
  // Face the mouse toward the Regulator so the toy-scope frames it too,
  // nudging the angle to whichever nearby heading looks down a corridor
  // instead of straight into a wall.
  const bossAngle = Math.atan2(state.boss.y - state.player.y, state.boss.x - state.player.x);
  let bestAngle = bossAngle;
  let bestDist = -1;
  for (let offset = -0.24; offset <= 0.24; offset += 0.08) {
    const dist = castRay(state, bossAngle + offset).dist;
    if (dist > bestDist) { bestDist = dist; bestAngle = bossAngle + offset; }
  }
  state.player.angle = bestAngle;
}

export function stageShot(name) {
  if (name === 'title') {
    const run = newRun('gearhaven-cover');
    const state = startFloor(run, 4);
    tour(state, nearestFirst(state, state.cogs, 6));
    state.mode = 'title';
    state.banner = '';
    return state;
  }
  if (name === 'pulse') {
    const run = newRun('gearhaven-ribbon');
    const state = startFloor(run, 2);
    tour(state, nearestFirst(state, state.cogs, 11));
    tour(state, nearestFirst(state, state.springs, 1));
    driveTo(state, state.key.x, state.key.y);
    // Gather the sentries close, then ring the chime for the camera.
    state.sentries.forEach((sentry, i) => {
      sentry.x = state.player.x + (i - 1) * 2.2;
      sentry.y = state.player.y - 2.4 + (i % 2) * 1.4;
      sentry.path = null;
    });
    poseBossNear(state, 3);
    state.pulseCooldown = 0;
    firePulse(state);
    state.pulse.age = 0.34;
    setBanner(state, 'Chime pulse! The sentries seize up!', 9);
    state.toastUntil = state.time + 9;
    state.player.invuln = 0;
    return state;
  }
  if (name === 'complete') {
    const run = newRun('gearhaven-clear');
    const state = startFloor(run, 4);
    tour(state, nearestFirst(state, state.cogs, 19));
    tour(state, nearestFirst(state, state.springs, 2));
    driveTo(state, state.key.x, state.key.y);
    driveTo(state, state.exit.x, state.exit.y);
    if (state.mode === 'play') {
      state.player.x = state.exit.x + 0.5;
      state.player.y = state.exit.y + 0.5;
      updateWorld(state, IDLE, 1 / 30);
    }
    state.banner = '';
    return state;
  }
  // Cover: mid-run on the Gearworks, key in hand, Regulator in frame.
  const run = newRun('gearhaven-cover');
  const state = startFloor(run, 4);
  tour(state, nearestFirst(state, state.cogs, 17));
  tour(state, nearestFirst(state, state.springs, 2));
  driveTo(state, state.key.x, state.key.y);
  if (state.cogsGot < 17) tour(state, nearestFirst(state, state.cogs, 17 - state.cogsGot));
  // End the tour mid-floor so the mouse, the Regulator and their labels sit
  // clear of the banner and the frame edges for the cover.
  driveTo(state, Math.floor(state.maze.cols * 0.58), Math.floor(state.maze.rows * 0.46), 60);
  poseBossNear(state, 4);
  // Spread the sentries out for the cover instead of letting them pile up
  // on the mouse during the tour.
  const sentrySpots = [[0.16, 0.2], [0.82, 0.3], [0.3, 0.78], [0.72, 0.84], [0.5, 0.14], [0.12, 0.58]];
  state.sentries.forEach((sentry, i) => {
    const [fx, fy] = sentrySpots[i % sentrySpots.length];
    sentry.x = Math.floor(state.maze.cols * fx) + 0.5;
    sentry.y = Math.floor(state.maze.rows * fy) + 0.5;
    sentry.path = null;
    sentry.stunned = 0;
  });
  awardBadge(state, 'chart');
  setBanner(state, 'The Grand Regulator guards the gear gate!', 30);
  state.player.invuln = 0;
  state.toast = '';
  state.toastUntil = 0;
  return state;
}

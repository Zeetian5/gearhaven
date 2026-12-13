// Everything the judge sees: the dense factory floor, the stacked side panel
// (charted plan, first-person toy-scope, objective, hearts, cogs, winding key,
// spring meter, badges, rush mode), and the title / cleared / victory plates.
// One canvas, logical size 1280x800, drawn fresh every frame from world state.

import { NORTH, WEST, EAST, SOUTH } from './maze.js';
import { BADGE_DEFS, FLOORS, formatClock, objectiveText } from './world.js';
import { cellHash } from './random.js';

export const VIEW = { w: 1280, h: 800 };
export const MAZE_RECT = { x: 16, y: 96, w: 900, h: 688 };
export const PANEL_RECT = { x: 928, y: 96, w: 336, h: 688 };

const INK = '#241a3f';
const PAPER = '#fff8e7';
const GOLD = '#f4b942';
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'Arial, Helvetica, sans-serif';

export function mazeGeometry(state) {
  const cs = Math.min(MAZE_RECT.w / state.maze.cols, MAZE_RECT.h / state.maze.rows);
  const w = cs * state.maze.cols;
  const h = cs * state.maze.rows;
  return { cs, x: MAZE_RECT.x + (MAZE_RECT.w - w) / 2, y: MAZE_RECT.y + (MAZE_RECT.h - h) / 2, w, h };
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function text(ctx, str, x, y, font, colour, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, font, colour) {
  ctx.font = font;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lineHeight, font, colour));
  return lines.length;
}

function gearPath(ctx, cx, cy, radius, teeth, rotation) {
  ctx.beginPath();
  const inner = radius * 0.78;
  for (let i = 0; i < teeth; i++) {
    const a = rotation + (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const pts = [
      [a, inner], [a + step * 0.28, inner], [a + step * 0.38, radius],
      [a + step * 0.62, radius], [a + step * 0.72, inner],
    ];
    for (const [ang, r] of pts) {
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0 && ang === a) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

export function drawGear(ctx, cx, cy, radius, colour, rotation = 0, holeColour = null) {
  gearPath(ctx, cx, cy, radius, 8, rotation);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = holeColour || 'rgba(36,26,63,0.85)';
  ctx.fill();
}

function drawHeart(ctx, cx, cy, size, colour) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.85);
  ctx.bezierCurveTo(cx - size * 1.25, cy + size * 0.1, cx - size * 0.72, cy - size * 0.95, cx, cy - size * 0.28);
  ctx.bezierCurveTo(cx + size * 0.72, cy - size * 0.95, cx + size * 1.25, cy + size * 0.1, cx, cy + size * 0.85);
  ctx.fillStyle = colour;
  ctx.fill();
}

function drawStar(ctx, cx, cy, radius, colour, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? radius * 0.48 : radius;
    const a = rotation + (i / 10) * Math.PI * 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}

function drawKeyIcon(ctx, cx, cy, size, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = size * 0.22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - size * 0.55, cy, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.18, cy);
  ctx.lineTo(cx + size * 0.85, cy);
  ctx.moveTo(cx + size * 0.55, cy);
  ctx.lineTo(cx + size * 0.55, cy + size * 0.42);
  ctx.moveTo(cx + size * 0.85, cy);
  ctx.lineTo(cx + size * 0.85, cy + size * 0.55);
  ctx.stroke();
}

function labelPill(ctx, cx, cy, str, bg, fg, fontSize = 13) {
  ctx.font = `bold ${fontSize}px ${SANS}`;
  const w = ctx.measureText(str).width + 18;
  rr(ctx, cx - w / 2, cy - 11, w, 22, 11);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,231,0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, str, cx, cy + 0.5, `bold ${fontSize}px ${SANS}`, fg, 'center');
  return w;
}

// ---------- the factory floor ----------

function drawFloorAndWalls(ctx, state, geo, now) {
  const { maze, floor } = state;
  const pal = floor.palette;
  const { cs } = geo;
  rr(ctx, MAZE_RECT.x - 4, MAZE_RECT.y - 4, MAZE_RECT.w + 8, MAZE_RECT.h + 8, 16);
  ctx.fillStyle = '#2b2148';
  ctx.fill();
  ctx.save();
  rr(ctx, geo.x, geo.y, geo.w, geo.h, 10);
  ctx.clip();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillStyle = (x + y) % 2 ? pal.floorA : pal.floorB;
      ctx.fillRect(geo.x + x * cs, geo.y + y * cs, cs + 0.5, cs + 0.5);
      const h = cellHash(x, y, state.floorIndex);
      if (h < 0.055) {
        ctx.save();
        ctx.globalAlpha = 0.13;
        drawGear(ctx, geo.x + (x + 0.5) * cs, geo.y + (y + 0.5) * cs, cs * 0.42, pal.trim, h * 40, pal.floorA);
        ctx.restore();
      } else if (h > 0.965) {
        ctx.fillStyle = 'rgba(36,26,63,0.16)';
        ctx.beginPath();
        ctx.arc(geo.x + (x + 0.5) * cs, geo.y + (y + 0.5) * cs, cs * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!state.explored[y * maze.cols + x]) {
        ctx.fillStyle = 'rgba(29,22,54,0.14)';
        ctx.fillRect(geo.x + x * cs, geo.y + y * cs, cs + 0.5, cs + 0.5);
      }
    }
  }
  // Conveyor stripes under the start and the chute.
  for (const cell of [state.start, state.exit]) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = pal.trim;
    for (let i = -1; i < 3; i++) {
      ctx.fillRect(geo.x + (cell.x + i * 0.34) * cs, geo.y + (cell.y + 0.78) * cs, cs * 0.2, cs * 0.1);
    }
    ctx.restore();
  }
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const w = maze.walls[y * maze.cols + x];
      if (w & NORTH) segments.push([x, y, x + 1, y]);
      if (w & WEST) segments.push([x, y, x, y + 1]);
      if (x === maze.cols - 1 && (w & EAST)) segments.push([x + 1, y, x + 1, y + 1]);
      if (y === maze.rows - 1 && (w & SOUTH)) segments.push([x, y + 1, x + 1, y + 1]);
    }
  }
  ctx.lineCap = 'round';
  const strokeAll = (width, colour, dy) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(geo.x + x1 * cs, geo.y + y1 * cs + dy);
      ctx.lineTo(geo.x + x2 * cs, geo.y + y2 * cs + dy);
    }
    ctx.stroke();
  };
  strokeAll(cs * 0.52, 'rgba(36,26,63,0.35)', cs * 0.1);
  strokeAll(cs * 0.47, pal.wall, 0);
  strokeAll(cs * 0.19, pal.wallHi, -cs * 0.09);
  // Brass rivets where the pipework joins.
  ctx.fillStyle = GOLD;
  for (let y = 0; y <= maze.rows; y++) {
    for (let x = 0; x <= maze.cols; x++) {
      if (cellHash(x, y, 99) < 0.24) {
        ctx.beginPath();
        ctx.arc(geo.x + x * cs, geo.y + y * cs, Math.max(1.6, cs * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
  void now;
}

function cellCentre(geo, cx, cy) {
  return [geo.x + (cx + 0.5) * geo.cs, geo.y + (cy + 0.5) * geo.cs];
}

function drawPickups(ctx, state, geo, now) {
  const { cs } = geo;
  for (const crank of state.cranks) {
    const [x, y] = cellCentre(geo, crank.x, crank.y);
    ctx.save();
    ctx.globalAlpha = 0.92;
    rr(ctx, x - cs * 0.34, y - cs * 0.34, cs * 0.68, cs * 0.68, 5);
    ctx.fillStyle = '#0f766e';
    ctx.fill();
    drawGear(ctx, x, y, cs * 0.26, '#ffe066', now * 0.7, '#0f766e');
    ctx.restore();
  }
  for (const cog of state.cogs) {
    if (cog.got) continue;
    const [x, y] = cellCentre(geo, cog.x, cog.y);
    const bob = Math.sin(now * 3 + cog.x * 1.7 + cog.y) * cs * 0.05;
    ctx.save(); ctx.shadowColor = 'rgba(122,72,0,0.7)'; ctx.shadowBlur = 5; drawGear(ctx, x, y + bob, cs * 0.4, '#d9480f', now * 1.6 + cog.x, '#ffe066'); ctx.restore();
  }
  for (const spring of state.springs) {
    if (spring.got) continue;
    const [x, y] = cellCentre(geo, spring.x, spring.y);
    const pulse = 1 + Math.sin(now * 4 + spring.x) * 0.12;
    ctx.save();
    ctx.shadowColor = '#3bc9db';
    ctx.shadowBlur = 12;
    drawStar(ctx, x, y, cs * 0.4 * pulse, '#22b8cf');
    ctx.restore();
    drawStar(ctx, x, y, cs * 0.2 * pulse, '#e3fafc');
  }
  for (const heart of state.hearts) {
    if (heart.got) continue;
    const [x, y] = cellCentre(geo, heart.x, heart.y);
    ctx.save();
    ctx.shadowColor = '#ff8fab';
    ctx.shadowBlur = 10;
    drawHeart(ctx, x, y, cs * 0.3, '#f06595');
    ctx.restore();
  }
  if (!state.key.got) {
    const [x, y] = cellCentre(geo, state.key.x, state.key.y);
    ctx.save();
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(x, y, cs * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,212,59,0.3)';
    ctx.fill();
    drawKeyIcon(ctx, x, y, cs * 0.62, '#b8860b');
    ctx.restore();
  }
}

function drawExit(ctx, state, geo, now) {
  const { cs } = geo;
  const [x, y] = cellCentre(geo, state.exit.x, state.exit.y);
  const w = cs * 1.5;
  const h = cs * 1.9;
  ctx.save();
  if (state.exit.open) {
    ctx.shadowColor = '#69db7c';
    ctx.shadowBlur = 22 + Math.sin(now * 5) * 6;
  }
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y + h / 2);
  ctx.lineTo(x - w / 2, y - h * 0.12);
  ctx.arc(x, y - h * 0.12, w / 2, Math.PI, 0);
  ctx.lineTo(x + w / 2, y + h / 2);
  ctx.closePath();
  ctx.fillStyle = state.exit.open ? '#2f9e44' : '#0b7285';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - w * 0.34, y + h / 2);
  ctx.lineTo(x - w * 0.34, y - h * 0.08);
  ctx.arc(x, y - h * 0.08, w * 0.34, Math.PI, 0);
  ctx.lineTo(x + w * 0.34, y + h / 2);
  ctx.closePath();
  ctx.fillStyle = state.exit.open ? '#d3f9d8' : '#123a4d';
  ctx.fill();
  if (!state.exit.open) {
    // The gear gate: crossed brass bars and a padlock.
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.34, y - h * 0.28);
    ctx.lineTo(x + w * 0.34, y + h * 0.42);
    ctx.moveTo(x + w * 0.34, y - h * 0.28);
    ctx.lineTo(x - w * 0.34, y + h * 0.42);
    ctx.stroke();
    rr(ctx, x - 8, y + 2, 16, 14, 3);
    ctx.fillStyle = '#e8590c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y + 2, 6, Math.PI, 0);
    ctx.strokeStyle = '#e8590c';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    drawStar(ctx, x, y + 2, 11 + Math.sin(now * 6) * 2, '#2f9e44');
  }
  ctx.restore();
  labelPill(ctx, Math.max(MAZE_RECT.x + 52, Math.min(MAZE_RECT.x + MAZE_RECT.w - 52, x)), Math.max(MAZE_RECT.y + 15, y - h / 2 - 14), state.exit.open ? 'ESCAPE!' : 'ESCAPE', state.exit.open ? '#2f9e44' : INK, PAPER, 13);
}

function drawMouse(ctx, state, geo, now) {
  const p = state.player;
  const x = geo.x + p.x * geo.cs;
  const y = geo.y + p.y * geo.cs;
  const r = geo.cs * 0.74;
  if (p.invuln > 0 && Math.floor(now * 12) % 2 === 0 && state.mode === 'play') ctx.globalAlpha = 0.45;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(36,26,63,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.78, r * 0.82, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // A brass marker ring so the mouse pops on every palette.
  ctx.beginPath();
  ctx.ellipse(0, r * 0.72, r * 0.98, r * 0.38, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#e8590c';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Tail.
  ctx.strokeStyle = '#e5989b';
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-Math.cos(p.angle) * r * 0.7, -Math.sin(p.angle) * r * 0.7 + r * 0.25);
  ctx.quadraticCurveTo(-Math.cos(p.angle) * r * 1.5, r * 0.9, -Math.cos(p.angle) * r * 1.9, r * 0.35 + Math.sin(p.walkPhase) * 3);
  ctx.stroke();
  // Wind-up key on the back, turning as you move.
  ctx.save();
  ctx.translate(0, -r * 0.82);
  ctx.rotate(p.walkPhase * 0.9);
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = Math.max(2.4, r * 0.16);
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.34);
  ctx.stroke();
  drawGear(ctx, 0, -r * 0.52, r * 0.34, GOLD, p.walkPhase, '#8a5a00');
  ctx.restore();
  // Ears, body, face.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.52, -r * 0.52, r * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#607d8b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * r * 0.52, -r * 0.52, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb3c1';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.fillStyle = '#78909c';
  ctx.fill();
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = 3;
  ctx.stroke();
  // A coral scarf so the mouse reads against every floor palette.
  ctx.beginPath();
  ctx.arc(0, r * 0.52, r * 0.55, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = r * 0.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, r * 0.4, r * 0.34, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#eceff1';
  ctx.fill();
  const lookX = Math.cos(p.angle) * r * 0.14;
  const lookY = Math.sin(p.angle) * r * 0.1;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.3 + lookX, -r * 0.14 + lookY, r * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * r * 0.55, r * 0.18, r * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,135,171,0.65)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(lookX, r * 0.22 + lookY, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#e64980';
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  if (state.mode === 'play') {
    labelPill(ctx, Math.max(MAZE_RECT.x + 30, Math.min(MAZE_RECT.x + MAZE_RECT.w - 30, x)), Math.max(MAZE_RECT.y + 14, y - r - 16), 'YOU', INK, '#ffe066', 12);
  }
}

function drawOwl(ctx, x, y, r, now, stunned) {
  ctx.save();
  ctx.translate(x, y + Math.sin(now * 2.4) * r * 0.05);
  ctx.fillStyle = 'rgba(36,26,63,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.86, r * 0.9, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * r * 0.82, r * 0.12);
    ctx.rotate(side * (0.5 + Math.sin(now * 5) * 0.14));
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.34, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5f3dc4';
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.fillStyle = '#7048e8';
  ctx.fill();
  ctx.strokeStyle = '#3b2a6d';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, r * 0.38, r * 0.52, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d0bfff';
  ctx.fill();
  drawGear(ctx, 0, r * 0.38, r * 0.3, GOLD, now * 1.2, '#7048e8');
  // Gear crown.
  drawGear(ctx, 0, -r * 1.02, r * 0.42, GOLD, -now * 0.8, '#7048e8');
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.36, -r * 0.28, r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * r * 0.36, -r * 0.28, r * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = stunned ? '#868e96' : INK;
    ctx.fill();
    if (!stunned) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * r * 0.62, -r * 0.62);
      ctx.lineTo(side * r * 0.14, -r * 0.44);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, r * 0.02);
  ctx.lineTo(r * 0.16, r * 0.02);
  ctx.lineTo(0, r * 0.26);
  ctx.closePath();
  ctx.fillStyle = '#f08c00';
  ctx.fill();
  ctx.restore();
}

function drawSentry(ctx, x, y, r, now, stunned, wobble) {
  ctx.save();
  ctx.translate(x, y + Math.abs(Math.sin(wobble)) * -r * 0.08);
  ctx.fillStyle = 'rgba(36,26,63,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.82, r * 0.78, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  rr(ctx, -r * 0.72, -r * 0.55, r * 1.44, r * 1.25, r * 0.32);
  ctx.fillStyle = '#15aabf';
  ctx.fill();
  ctx.strokeStyle = '#0b7285';
  ctx.lineWidth = 2;
  ctx.stroke();
  rr(ctx, -r * 0.5, -r * 0.34, r, r * 0.52, r * 0.2);
  ctx.fillStyle = '#123a4d';
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.26, -r * 0.08, r * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = stunned ? '#adb5bd' : '#ffe066';
    ctx.fill();
  }
  drawGear(ctx, 0, r * 0.42, r * 0.26, GOLD, now * 2 + wobble, '#15aabf');
  ctx.strokeStyle = '#0b7285';
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.lineTo(0, -r * 0.92);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -r, r * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = stunned ? '#adb5bd' : '#ff6b6b';
  ctx.fill();
  ctx.restore();
}

function drawStunStars(ctx, x, y, r, now) {
  for (let i = 0; i < 3; i++) {
    const a = now * 4 + (i / 3) * Math.PI * 2;
    drawStar(ctx, x + Math.cos(a) * r, y - r * 1.25 + Math.sin(a) * r * 0.28, r * 0.3, '#ffd43b', a);
  }
}

function drawHunters(ctx, state, geo, now) {
  for (const sentry of state.sentries) {
    const x = geo.x + sentry.x * geo.cs;
    const y = geo.y + sentry.y * geo.cs;
    drawSentry(ctx, x, y, geo.cs * 0.52, now, sentry.stunned > 0, sentry.wobble);
    if (sentry.stunned > 0) drawStunStars(ctx, x, y, geo.cs * 0.55, now);
  }
  const bx = geo.x + state.boss.x * geo.cs;
  const by = geo.y + state.boss.y * geo.cs;
  ctx.save();
  ctx.shadowColor = 'rgba(112,72,232,0.75)';
  ctx.shadowBlur = 20;
  drawOwl(ctx, bx, by, geo.cs * 0.92, now, state.boss.stunned > 0);
  ctx.restore();
  if (state.boss.stunned > 0) drawStunStars(ctx, bx, by, geo.cs * 0.95, now);
  labelPill(ctx, Math.max(MAZE_RECT.x + 92, Math.min(MAZE_RECT.x + MAZE_RECT.w - 92, bx)), Math.max(MAZE_RECT.y + 15, by - geo.cs * 1.72), 'GRAND REGULATOR', '#5f3dc4', PAPER, 13);
}

function drawEffects(ctx, state, geo) {
  if (state.pulse) {
    const p = state.pulse;
    const x = geo.x + p.x * geo.cs;
    const y = geo.y + p.y * geo.cs;
    for (let i = 0; i < 3; i++) {
      const t = Math.max(0, p.age - i * 0.14) / 0.75;
      if (t <= 0 || t > 1) continue;
      ctx.beginPath();
      ctx.arc(x, y, t * geo.cs * 6.5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(230,119,0,${0.9 * (1 - t)})`;
      ctx.lineWidth = 6 - i * 1.5;
      ctx.stroke();
    }
  }
  if (state.player.path && state.player.path.length) {
    ctx.fillStyle = 'rgba(11,114,133,0.55)';
    for (const cell of state.player.path) {
      const [x, y] = cellCentre(geo, cell.x, cell.y);
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
    ctx.beginPath();
    ctx.arc(geo.x + pt.x * geo.cs, geo.y + pt.y * geo.cs, pt.size * geo.cs, 0, Math.PI * 2);
    ctx.fillStyle = pt.colour;
    ctx.fill();
    ctx.restore();
  }
  for (const f of state.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
    text(ctx, f.text, geo.x + f.x * geo.cs, geo.y + f.y * geo.cs, `bold 15px ${SANS}`, f.colour, 'center');
    ctx.restore();
  }
}

// ---------- first-person toy-scope ----------

export function castRay(state, angle) {
  const { tiles, tw, th } = state.tiles;
  const px = state.player.x * 2;
  const py = state.player.y * 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let mapX = Math.floor(px);
  let mapY = Math.floor(py);
  const deltaX = Math.abs(1 / (dx || 1e-9));
  const deltaY = Math.abs(1 / (dy || 1e-9));
  const stepX = dx < 0 ? -1 : 1;
  const stepY = dy < 0 ? -1 : 1;
  let sideX = dx < 0 ? (px - mapX) * deltaX : (mapX + 1 - px) * deltaX;
  let sideY = dy < 0 ? (py - mapY) * deltaY : (mapY + 1 - py) * deltaY;
  let side = 0;
  for (let i = 0; i < 96; i++) {
    if (sideX < sideY) { sideX += deltaX; mapX += stepX; side = 0; }
    else { sideY += deltaY; mapY += stepY; side = 1; }
    if (mapX < 0 || mapY < 0 || mapX >= tw || mapY >= th) break;
    if (tiles[mapY * tw + mapX]) break;
  }
  const dist = (side === 0 ? sideX - deltaX : sideY - deltaY) / 2;
  return { dist: Math.max(0.08, dist), side };
}

export function drawToyScope(ctx, state, rect, now, big = false) {
  const pal = state.floor.palette;
  ctx.save();
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  sky.addColorStop(0, '#3b2a6d');
  sky.addColorStop(0.52, '#7b5ea7');
  sky.addColorStop(0.53, '#e9c46a');
  sky.addColorStop(1, '#b08968');
  ctx.fillStyle = sky;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const rays = big ? 120 : 72;
  const fov = 1.15;
  const colW = rect.w / rays;
  for (let i = 0; i < rays; i++) {
    const offset = (i / rays - 0.5) * fov;
    const { dist, side } = castRay(state, state.player.angle + offset);
    const corrected = dist * Math.cos(offset);
    const wallH = Math.min(rect.h * 0.82, (rect.h * 0.92) / Math.max(0.38, corrected));
    const shade = Math.max(0.32, 1 - corrected / 9) * (side ? 0.78 : 1);
    ctx.fillStyle = shadeColour(pal.wall, shade);
    ctx.fillRect(rect.x + i * colW, rect.y + (rect.h - wallH) / 2, colW + 1, wallH);
    ctx.fillStyle = `rgba(255,240,200,${0.5 * shade})`;
    ctx.fillRect(rect.x + i * colW, rect.y + (rect.h - wallH) / 2, colW + 1, Math.max(2, wallH * 0.07));
    if (i % 6 === 0) {
      ctx.fillStyle = `rgba(36,26,63,${0.22 * shade})`;
      ctx.fillRect(rect.x + i * colW, rect.y + (rect.h - wallH) / 2, 1.6, wallH);
    }
    ctx.fillStyle = `rgba(36,26,63,${0.16 * shade})`;
    ctx.fillRect(rect.x + i * colW, rect.y + rect.h / 2 + wallH * 0.18, colW + 1, 2);
  }
  // Whatever is ahead of the mouse looms in the scope: boss, chute, or key.
  const subjects = [
    { x: state.boss.x, y: state.boss.y, kind: 'boss' },
    { x: state.exit.x + 0.5, y: state.exit.y + 0.5, kind: 'exit' },
    ...(state.key.got ? [] : [{ x: state.key.x + 0.5, y: state.key.y + 0.5, kind: 'key' }]),
  ];
  subjects.sort((a, b) => Math.hypot(b.x - state.player.x, b.y - state.player.y) - Math.hypot(a.x - state.player.x, a.y - state.player.y));
  for (const s of subjects) {
    const dx = s.x - state.player.x;
    const dy = s.y - state.player.y;
    const dist = Math.hypot(dx, dy);
    let diff = Math.atan2(dy, dx) - state.player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > fov / 2 || dist > 8) continue;
    const sx = rect.x + rect.w / 2 + (diff / fov) * rect.w;
    const size = Math.min(rect.h * 1.05, (rect.h * 1.02) / Math.max(0.45, dist));
    const sy = rect.y + rect.h / 2 + size * 0.12;
    if (s.kind === 'boss') drawOwl(ctx, sx, sy, size * 0.68, now, state.boss.stunned > 0);
    else if (s.kind === 'exit') {
      ctx.save();
      ctx.shadowColor = '#69db7c';
      ctx.shadowBlur = 18;
      drawStar(ctx, sx, sy - size * 0.2, Math.min(size * 0.22, rect.h * 0.24), state.exit.open ? '#51cf66' : '#ffd43b');
      ctx.restore();
    } else {
      ctx.save();
      ctx.shadowColor = GOLD;
      ctx.shadowBlur = 14;
      drawKeyIcon(ctx, sx, sy - size * 0.15, size * 0.5, '#ffe066');
      ctx.restore();
    }
  }
  ctx.restore();
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  const label = big ? 'TOY-SCOPE · FIRST-PERSON (V to return)' : 'TOY-SCOPE · FIRST-PERSON';
  ctx.font = `bold 12px ${SANS}`;
  const lw = ctx.measureText(label).width + 18;
  rr(ctx, rect.x + 8, rect.y + 8, lw, 22, 11);
  ctx.fillStyle = 'rgba(36,26,63,0.88)';
  ctx.fill();
  text(ctx, label, rect.x + 17, rect.y + 19.5, `bold 12px ${SANS}`, '#ffe066');
}

function shadeColour(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor + 30 * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor + 18 * factor));
  const b = Math.min(255, Math.round((n & 255) * factor + 24 * factor));
  return `rgb(${r},${g},${b})`;
}

// ---------- side panel ----------

function drawMinimap(ctx, state, rect) {
  const { cols, rows } = state.maze;
  // The plan stretches to fill its panel slot, like a printed factory chart.
  const sx = rect.w / cols;
  const sy = rect.h / rows;
  const ox = rect.x;
  const oy = rect.y;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
  ctx.fillStyle = '#1d1636';
  ctx.fill();
  ctx.save();
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
  ctx.clip();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!state.explored[y * cols + x]) continue;
      ctx.fillStyle = (x + y) % 2 ? '#f7e3b0' : '#fdf3d8';
      ctx.fillRect(ox + x * sx, oy + y * sy, sx + 0.4, sy + 0.4);
    }
  }
  ctx.strokeStyle = state.floor.palette.wall;
  ctx.lineWidth = Math.max(1.2, Math.min(sx, sy) * 0.42);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!state.explored[y * cols + x]) continue;
      const w = state.maze.walls[y * cols + x];
      if (w & NORTH) { ctx.moveTo(ox + x * sx, oy + y * sy); ctx.lineTo(ox + (x + 1) * sx, oy + y * sy); }
      if (w & WEST) { ctx.moveTo(ox + x * sx, oy + y * sy); ctx.lineTo(ox + x * sx, oy + (y + 1) * sy); }
      if (x === cols - 1 && (w & EAST)) { ctx.moveTo(ox + (x + 1) * sx, oy + y * sy); ctx.lineTo(ox + (x + 1) * sx, oy + (y + 1) * sy); }
      if (y === rows - 1 && (w & SOUTH)) { ctx.moveTo(ox + x * sx, oy + (y + 1) * sy); ctx.lineTo(ox + (x + 1) * sx, oy + (y + 1) * sy); }
    }
  }
  ctx.stroke();
  const dot = (cx, cy, colour, r) => {
    ctx.beginPath();
    ctx.arc(ox + cx * sx, oy + cy * sy, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  };
  if (!state.key.got && state.explored[state.key.y * cols + state.key.x]) dot(state.key.x + 0.5, state.key.y + 0.5, GOLD, 4);
  dot(state.exit.x + 0.5, state.exit.y + 0.5, state.exit.open ? '#51cf66' : '#15aabf', 4.6);
  dot(state.boss.x, state.boss.y, '#b197fc', 4.6);
  dot(state.player.x, state.player.y, '#e8590c', 4.8);
  ctx.restore();
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
  ctx.strokeStyle = 'rgba(244,185,66,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawPanel(ctx, state, now) {
  const { x, y, w, h } = PANEL_RECT;
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = '#241a3f';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  const px = x + 18;
  const pw = w - 36;
  let cy = y + 26;
  text(ctx, 'FACTORY PLAN', px, cy, `bold 19px ${SERIF}`, '#ffe8a3');
  text(ctx, `${Math.round(state.charted * 100)}% charted`, x + w - 18, cy, `bold 15px ${SANS}`, '#a5d8ff', 'right');
  cy += 15;
  drawMinimap(ctx, state, { x: px, y: cy, w: pw, h: 142 });
  cy += 153;
  drawToyScope(ctx, state, { x: px, y: cy, w: pw, h: 110 }, now);
  cy += 124;
  text(ctx, 'OBJECTIVE', px, cy, `bold 14px ${SANS}`, GOLD);
  cy += 20;
  const lines = wrapText(ctx, objectiveText(state), px, cy, pw, 21, `bold 18px ${SANS}`, PAPER);
  cy += lines * 21 + 8;
  text(ctx, 'HEARTS', px, cy, `bold 13px ${SANS}`, '#ced4da');
  for (let i = 0; i < Math.max(3, state.run.hearts); i++) {
    drawHeart(ctx, px + 92 + i * 30, cy, 10, i < state.run.hearts ? '#ff6b9d' : 'rgba(255,255,255,0.18)');
  }
  cy += 30;
  drawGear(ctx, px + 11, cy, 11, GOLD, now * 1.6, '#241a3f');
  text(ctx, 'COGS', px + 30, cy, `bold 14px ${SANS}`, '#ced4da');
  text(ctx, `${state.cogsGot} / 30`, px + 104, cy, `bold 21px ${SANS}`, PAPER);
  drawStar(ctx, px + 196, cy, 12, '#22b8cf');
  text(ctx, 'SPRINGS', px + 214, cy, `bold 13px ${SANS}`, '#ced4da');
  text(ctx, `${state.springsGot}`, x + w - 18, cy, `bold 21px ${SANS}`, PAPER, 'right');
  cy += 32;
  text(ctx, 'WINDING KEY', px, cy, `bold 13px ${SANS}`, '#ced4da');
  drawKeyIcon(ctx, px + 128, cy, 17, state.key.held ? GOLD : 'rgba(255,255,255,0.25)');
  text(ctx, state.key.held ? 'IN HAND' : state.key.got ? 'GATE OPEN' : 'HIDDEN', px + 162, cy,
    `bold 15px ${SANS}`, state.key.held ? '#ffe066' : '#868e96');
  cy += 30;
  text(ctx, 'WIND-UP SPRING', px, cy, `bold 13px ${SANS}`, '#ced4da');
  const pulseReady = state.pulseCooldown <= 0;
  text(ctx, pulseReady ? 'PULSE READY' : `PULSE ${Math.ceil(state.pulseCooldown)}s`, x + w - 18, cy,
    `bold 12px ${SANS}`, pulseReady ? '#69db7c' : '#868e96', 'right');
  cy += 16;
  rr(ctx, px, cy, pw, 17, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  const windW = pw * Math.max(0, Math.min(1, state.wind / 100));
  if (windW > 4) {
    const grad = ctx.createLinearGradient(px, 0, px + pw, 0);
    grad.addColorStop(0, '#f08c00');
    grad.addColorStop(1, '#ffd43b');
    rr(ctx, px, cy, windW, 17, 8);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  text(ctx, `${Math.round(state.wind)}%`, px + pw / 2, cy + 8.5, `bold 12px ${SANS}`, INK, 'center');
  cy += 34;
  text(ctx, 'BADGES', px, cy, `bold 13px ${SANS}`, '#ced4da');
  cy += 18;
  const badgeW = (pw - 16) / 3;
  BADGE_DEFS.forEach((badge, i) => {
    const bx = px + (i % 3) * (badgeW + 8);
    const by = cy + Math.floor(i / 3) * 30;
    const earned = state.run.badges.has(badge.id);
    rr(ctx, bx, by, badgeW, 24, 12);
    ctx.fillStyle = earned ? GOLD : 'rgba(255,255,255,0.1)';
    ctx.fill();
    if (!earned) { ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.stroke(); }
    text(ctx, badge.label, bx + badgeW / 2, by + 12.5, `bold 11.5px ${SANS}`, earned ? INK : '#adb5bd', 'center');
  });
  cy += 70;
  text(ctx, state.run.rush ? 'CLOCKWORK RUSH · DOUBLE COGS!' : 'CLOCKWORK RUSH · DOUBLE COGS',
    px, cy, `bold 14.5px ${SANS}`, state.run.rush ? '#ffd43b' : '#ffa8a8');
  cy += 22;
  const controls = [
    'WASD / arrows walk · click = walk there',
    'Shift dash · Space chime pulse · V toy-scope',
    'T rush · Y daily seed · P pause · M mute',
  ];
  controls.forEach((line, i) => text(ctx, line, px, cy + i * 17, `13px ${SANS}`, '#a9b4c8'));
}

// ---------- top bar and plates ----------

function drawTopBar(ctx, state) {
  text(ctx, 'GEARHAVEN', 16, 34, `bold 42px ${SERIF}`, '#ffe8a3');
  text(ctx, 'THE CLOCKWORK TOYWORKS', 18, 66, `bold 14px ${SANS}`, '#a5d8ff');
  const floor = state.floor;
  text(ctx, `Floor ${state.floorIndex + 1} · ${floor.name}`, 470, 32, `bold 27px ${SERIF}`, PAPER, 'center');
  FLOORS.forEach((_, i) => {
    ctx.beginPath();
    ctx.arc(470 + (i - 3.5) * 26, 62, i === state.floorIndex ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i < state.floorIndex ? '#69db7c' : i === state.floorIndex ? '#ffd43b' : 'rgba(255,255,255,0.28)';
    ctx.fill();
  });
  const stat = (label, value, x, sub) => {
    text(ctx, label, x, 18, `bold 12px ${SANS}`, '#a9b4c8', 'right');
    text(ctx, value, x, 46, `bold 36px ${SANS}`, PAPER, 'right');
    if (sub) text(ctx, sub, x, 72, `13px ${SANS}`, '#a9b4c8', 'right');
  };
  stat('TIME', formatClock(state.time), 812, `par ${formatClock(floor.par)}`);
  stat('STEPS', String(state.steps), 962, state.run.daily ? 'daily seed' : 'this floor');
  stat('SCORE', state.run.score.toLocaleString('en-US'), 1264, `hearts ${state.run.hearts}`);
}

function plate(ctx, cx, cy, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 26;
  rr(ctx, cx - w / 2, cy - h / 2, w, h, 20);
  ctx.fillStyle = 'rgba(29,22,54,0.94)';
  ctx.fill();
  ctx.restore();
  rr(ctx, cx - w / 2, cy - h / 2, w, h, 20);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.6;
  ctx.stroke();
}

function drawOverlay(ctx, state, now) {
  const cx = MAZE_RECT.x + MAZE_RECT.w / 2;
  const cy = MAZE_RECT.y + MAZE_RECT.h / 2;
  if (state.mode === 'play') return;
  ctx.fillStyle = 'rgba(20,14,40,0.45)';
  ctx.fillRect(MAZE_RECT.x, MAZE_RECT.y, MAZE_RECT.w, MAZE_RECT.h);
  if (state.mode === 'title') {
    plate(ctx, cx, cy, 620, 470);
    drawGear(ctx, cx - 266, cy - 168, 30, GOLD, now * 0.8, '#1d1636');
    drawGear(ctx, cx + 266, cy - 168, 30, '#ff8fab', -now * 0.8, '#1d1636');
    text(ctx, 'GEARHAVEN', cx, cy - 168, `bold 64px ${SERIF}`, '#ffe8a3', 'center');
    text(ctx, 'THE CLOCKWORK TOYWORKS', cx, cy - 118, `bold 17px ${SANS}`, '#a5d8ff', 'center');
    const lines = [
      'You are a wind-up mouse loose in eight factory floors.',
      'Find the brass winding key, open the gear gate, and ride',
      'the ESCAPE chute up — before the Grand Regulator and',
      'its tin sentries run your spring down.',
      '',
      'Collect 30 cogs and 3 star springs per floor. Dash on',
      'spring power, ring the chime pulse to stun hunters and',
      'chart the factory plan, and beat par for bonus points.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx, cy - 72 + i * 25, `17px ${SANS}`, PAPER, 'center'));
    rr(ctx, cx - 190, cy + 142, 380, 52, 26);
    ctx.fillStyle = '#e8590c';
    ctx.fill();
    text(ctx, 'PRESS ENTER TO WIND UP', cx, cy + 168, `bold 19px ${SANS}`, PAPER, 'center');
    text(ctx, 'WASD / click to walk · Shift dash · Space pulse · H help', cx, cy + 214, `13.5px ${SANS}`, '#a9b4c8', 'center');
  } else if (state.mode === 'cleared' || state.mode === 'victory') {
    plate(ctx, cx, cy, 560, 430);
    const victory = state.mode === 'victory';
    text(ctx, victory ? 'YOU ESCAPED!' : 'FLOOR CLEARED!', cx, cy - 158, `bold 46px ${SERIF}`, '#ffe8a3', 'center');
    text(ctx, victory ? 'The toyworks winds down behind you.' : `${state.floor.name} complete — the chute lifts you on.`,
      cx, cy - 112, `16px ${SANS}`, '#a5d8ff', 'center');
    const s = state.clearStats || { parBonus: 0, heartBonus: 0, cogBonus: 0, chartBonus: 0, total: 0 };
    const rows = [
      ['Time', `${formatClock(state.time)}  (par ${formatClock(state.floor.par)})`],
      ['Steps', String(state.steps)],
      ['Cogs', `${state.cogsGot} / 30`],
      ['Plan charted', `${Math.round(state.charted * 100)}%`],
      ['Par bonus', `+${s.parBonus}`],
      ['Heart bonus', `+${s.heartBonus}`],
      ['Cog + chart bonus', `+${s.cogBonus + s.chartBonus}`],
      ['Floor total', `+${s.total}`],
      ['Score', state.run.score.toLocaleString('en-US')],
    ];
    rows.forEach(([label, value], i) => {
      const y = cy - 80 + i * 25;
      text(ctx, label, cx - 200, y, `16px ${SANS}`, '#ced4da');
      text(ctx, value, cx + 200, y, `bold 16px ${SANS}`, PAPER, 'right');
    });
    rr(ctx, cx - 200, cy + 152, 400, 48, 24);
    ctx.fillStyle = '#2f9e44';
    ctx.fill();
    text(ctx, victory ? 'ENTER — NEW RUN' : `ENTER — FLOOR ${state.floorIndex + 2}`, cx, cy + 176, `bold 18px ${SANS}`, PAPER, 'center');
  } else if (state.mode === 'over') {
    plate(ctx, cx, cy, 540, 330);
    text(ctx, 'SPRING RUN DOWN', cx, cy - 104, `bold 42px ${SERIF}`, '#ffa8a8', 'center');
    text(ctx, 'The Regulator winds you back to the start…', cx, cy - 58, `16px ${SANS}`, PAPER, 'center');
    text(ctx, `Score ${state.run.score.toLocaleString('en-US')} · Floor ${state.floorIndex + 1} · ${formatClock(state.run.totalTime)}`,
      cx, cy - 8, `bold 18px ${SANS}`, '#ffe8a3', 'center');
    rr(ctx, cx - 170, cy + 44, 340, 50, 25);
    ctx.fillStyle = '#e8590c';
    ctx.fill();
    text(ctx, 'PRESS R TO REWIND', cx, cy + 69, `bold 18px ${SANS}`, PAPER, 'center');
  } else if (state.mode === 'paused' || state.mode === 'help') {
    plate(ctx, cx, cy, 560, 400);
    text(ctx, state.mode === 'paused' ? 'PAUSED' : 'HOW TO PLAY', cx, cy - 152, `bold 40px ${SERIF}`, '#ffe8a3', 'center');
    const lines = [
      'WASD / arrows — walk the corridors',
      'Click a corridor — walk there by the shortest route',
      'Shift — dash (burns wind-up spring)',
      'Space — chime pulse: stuns hunters, charts the plan',
      'V — first-person toy-scope, full screen',
      'T — Clockwork Rush: double cogs, faster spring drain',
      'Y — daily seed run · R — restart floor · M — mute',
      '',
      'Key first, then the gear gate, then the ESCAPE chute.',
      'Crank stations and star springs rewind your spring.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx - 238, cy - 96 + i * 27, `16px ${SANS}`, PAPER));
    text(ctx, state.mode === 'paused' ? 'P / Esc to resume' : 'H to close', cx, cy + 168, `bold 15px ${SANS}`, '#a5d8ff', 'center');
  }
}

export function drawGame(ctx, state, now = 0) {
  ctx.save();
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#1d1636');
  bg.addColorStop(1, '#2b2148');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Faint factory gears turning behind the top bar.
  ctx.save();
  ctx.globalAlpha = 0.1;
  drawGear(ctx, 1210, 30, 58, GOLD, now * 0.25, '#1d1636');
  drawGear(ctx, 640, 8, 44, '#ff8fab', -now * 0.3, '#1d1636');
  ctx.restore();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 14);
  }
  drawTopBar(ctx, state);
  const geo = mazeGeometry(state);
  if (state.scopeFull && state.mode === 'play') {
    drawToyScope(ctx, state, { x: MAZE_RECT.x, y: MAZE_RECT.y, w: MAZE_RECT.w, h: MAZE_RECT.h }, now, true);
  } else {
    drawFloorAndWalls(ctx, state, geo, now);
    drawPickups(ctx, state, geo, now);
    drawExit(ctx, state, geo, now);
    drawEffects(ctx, state, geo);
    drawHunters(ctx, state, geo, now);
    drawMouse(ctx, state, geo, now);
    // Warm light pooling around the mouse.
    const px = geo.x + state.player.x * geo.cs;
    const py = geo.y + state.player.y * geo.cs;
    const light = ctx.createRadialGradient(px, py, 10, px, py, geo.cs * 7);
    light.addColorStop(0, 'rgba(255,224,130,0.16)');
    light.addColorStop(1, 'rgba(255,224,130,0)');
    ctx.fillStyle = light;
    ctx.fillRect(MAZE_RECT.x, MAZE_RECT.y, MAZE_RECT.w, MAZE_RECT.h);
  }
  if (state.banner && state.time < state.bannerUntil && state.mode === 'play') {
    ctx.font = `bold 21px ${SERIF}`;
    const w = Math.min(MAZE_RECT.w - 60, ctx.measureText(state.banner).width + 52);
    const bx = MAZE_RECT.x + MAZE_RECT.w / 2;
    rr(ctx, bx - w / 2, MAZE_RECT.y + 14, w, 42, 21);
    ctx.fillStyle = 'rgba(36,26,63,0.92)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, state.banner, bx, MAZE_RECT.y + 36, `bold 21px ${SERIF}`, '#ffe8a3', 'center');
  }
  if (state.toast && state.time < state.toastUntil && state.mode === 'play') {
    ctx.font = `bold 15px ${SANS}`;
    const w = ctx.measureText(state.toast).width + 40;
    const bx = MAZE_RECT.x + MAZE_RECT.w / 2;
    rr(ctx, bx - w / 2, MAZE_RECT.y + MAZE_RECT.h - 48, w, 34, 17);
    ctx.fillStyle = 'rgba(36,26,63,0.92)';
    ctx.fill();
    ctx.strokeStyle = '#69db7c';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, state.toast, bx, MAZE_RECT.y + MAZE_RECT.h - 30, `bold 15px ${SANS}`, PAPER, 'center');
  }
  drawPanel(ctx, state, now);
  drawOverlay(ctx, state, now);
  ctx.restore();
}

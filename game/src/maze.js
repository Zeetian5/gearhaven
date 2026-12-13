// Maze construction for the clockwork toyworks: a seeded recursive-backtracker
// carves the corridors, then braiding knocks out extra walls so the factory
// floor loops like real machinery instead of dead-ending like a puzzle page.
// Walls live on cell edges; bit flags say which edges of a cell are closed.

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export const DIRS = [
  { dx: 0, dy: -1, bit: NORTH, opposite: SOUTH, name: 'north' },
  { dx: 1, dy: 0, bit: EAST, opposite: WEST, name: 'east' },
  { dx: 0, dy: 1, bit: SOUTH, opposite: NORTH, name: 'south' },
  { dx: -1, dy: 0, bit: WEST, opposite: EAST, name: 'west' },
];

export function generateMaze(cols, rows, rng, braidChance = 0.34) {
  const walls = new Uint8Array(cols * rows).fill(NORTH | EAST | SOUTH | WEST);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[(rows - 1) * cols] = 1;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[ny * cols + nx]) options.push({ dir, nx, ny });
    }
    if (!options.length) { stack.pop(); continue; }
    const { dir, nx, ny } = rng.pick(options);
    walls[cell.y * cols + cell.x] &= ~dir.bit;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Braiding: open a share of the remaining interior walls, favouring walls
  // that join two corridors, so chases can circle instead of trapping you.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const dir of [DIRS[1], DIRS[2]]) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (nx >= cols || ny >= rows) continue;
        if (!(walls[y * cols + x] & dir.bit)) continue;
        if (rng.chance(braidChance)) {
          walls[y * cols + x] &= ~dir.bit;
          walls[ny * cols + nx] &= ~dir.opposite;
        }
      }
    }
  }
  return { cols, rows, walls };
}

export function openNeighbours(maze, x, y) {
  const out = [];
  const w = maze.walls[y * maze.cols + x];
  for (const dir of DIRS) {
    if (w & dir.bit) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

// Breadth-first distances from one cell to everywhere: drives item placement,
// enemy hunting, click-to-walk paths and the par time.
export function distanceField(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [sy * maze.cols + sx];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    const x = idx % maze.cols;
    const y = Math.floor(idx / maze.cols);
    for (const n of openNeighbours(maze, x, y)) {
      const ni = n.y * maze.cols + n.x;
      if (dist[ni] === -1) {
        dist[ni] = dist[idx] + 1;
        queue.push(ni);
      }
    }
  }
  return dist;
}

export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [sy * maze.cols + sx];
  prev[sy * maze.cols + sx] = -1;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    const x = idx % maze.cols;
    const y = Math.floor(idx / maze.cols);
    if (x === tx && y === ty) break;
    for (const n of openNeighbours(maze, x, y)) {
      const ni = n.y * maze.cols + n.x;
      if (prev[ni] === -2) {
        prev[ni] = idx;
        queue.push(ni);
      }
    }
  }
  const target = ty * maze.cols + tx;
  if (prev[target] === -2) return null;
  const path = [];
  for (let cur = target; cur !== -1; cur = prev[cur]) {
    path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
  }
  return path.reverse();
}

// The wall segments touching a point, for circle collision. Each segment is
// in cell units: grid lines run along integer coordinates.
export function nearbyWallSegments(maze, px, py) {
  const segments = [];
  const cx = Math.floor(px);
  const cy = Math.floor(py);
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
      const w = maze.walls[y * maze.cols + x];
      if (w & NORTH) segments.push([x, y, x + 1, y]);
      if (w & WEST) segments.push([x, y, x, y + 1]);
      if (x === maze.cols - 1 && (w & EAST)) segments.push([x + 1, y, x + 1, y + 1]);
      if (y === maze.rows - 1 && (w & SOUTH)) segments.push([x, y + 1, x + 1, y + 1]);
    }
  }
  return segments;
}

export function circleHitsWall(maze, px, py, radius) {
  for (const [x1, y1, x2, y2] of nearbyWallSegments(maze, px, py)) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const len2 = vx * vx + vy * vy || 1;
    let t = ((px - x1) * vx + (py - y1) * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    const dx = px - (x1 + vx * t);
    const dy = py - (y1 + vy * t);
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

// A tile grid (walls become tiles) for the first-person toy-scope inset.
export function mazeToTiles(maze) {
  const tw = maze.cols * 2 + 1;
  const th = maze.rows * 2 + 1;
  const tiles = new Uint8Array(tw * th).fill(1);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      tiles[(y * 2 + 1) * tw + (x * 2 + 1)] = 0;
      const w = maze.walls[y * maze.cols + x];
      if (!(w & EAST)) tiles[(y * 2 + 1) * tw + (x * 2 + 2)] = 0;
      if (!(w & SOUTH)) tiles[(y * 2 + 2) * tw + (x * 2 + 1)] = 0;
    }
  }
  return { tiles, tw, th };
}

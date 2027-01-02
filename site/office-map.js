// The office as a place, in metres: where rooms, walls and desks stand, and how to get around them.
// x runs along the corridor, y from the back wall towards the windows. No drawing here, so it can be tested.
export const TILE = 0.2, HIGH = 2.8, DESK = { w: 1.8, d: 0.8, cellW: 2.7, cellD: 3.3 };
const WALL = 0.16, DOOR = 1.8, HALL = 5.4, AISLE = 1.5, FOOT = 0.25, SPARE = 0.05;

/** rooms: [{ id, desks: [...] }]. Every room gets at least one desk spot, so an empty room is still a room. */
export function layout(rooms) {
  const plan = rooms.map((r) => {
    const n = Math.max(1, r.desks.length), cols = n <= 4 ? 2 : n <= 6 ? 3 : n <= 12 ? 4 : 6;
    return { n, cols, rows: Math.ceil(n / cols), w: cols * DESK.cellW + 1.2 };
  });
  const depth = 0.4 + Math.max(...plan.map((p) => p.rows)) * DESK.cellD + AISLE;
  const w = plan.reduce((sum, p) => sum + p.w + WALL, WALL), h = depth + HALL;
  const solids = [{ x: -1, y: -1, w: w + 2, h: 1 + WALL }, { x: -1, y: h - WALL, w: w + 2, h: 1 + WALL }, { x: -1, y: -1, w: 1 + WALL, h: h + 2 }, { x: w - WALL, y: -1, w: 1 + WALL, h: h + 2 }];
  const fronts = [], sides = [], spots = [], places = [];
  let x = WALL;
  plan.forEach((p, i) => {
    const mid = x + p.w / 2, half = (p.w - DOOR) / 2;
    fronts.push({ x, y: depth - 0.06, w: half, h: 0.12 }, { x: mid + DOOR / 2, y: depth - 0.06, w: half, h: 0.12 });
    if (i < plan.length - 1) sides.push({ x: x + p.w, y: 0, w: WALL, h: depth });
    places.push({ id: rooms[i].id, x, y: WALL, w: p.w, h: depth - WALL, mid, rows: p.rows, door: DOOR, inside: { x: mid, y: depth - 0.75 }, faceInside: { x: mid, y: 0 } });
    const wide = Math.min(p.n, p.cols);
    for (let n = 0; n < p.n; n++) {
      const row = Math.floor(n / p.cols), cx = mid + (n % p.cols - (wide - 1) / 2) * DESK.cellW, y = 0.4 + row * DESK.cellD;
      solids.push({ x: cx - DESK.w / 2, y: y - 0.1, w: DESK.w, h: DESK.d + 0.1 }, { x: cx - 0.28, y: y + 0.95, w: 0.56, h: 0.5 });
      spots.push({ room: i, n, row, x: cx, y, front: { x: cx + 0.72, y: y + 1.72 }, face: { x: cx - 0.1, y } });
    }
    x += p.w + WALL;
  });
  solids.push(...fronts, ...sides);
  const home = places[Math.floor(places.length / 2)];
  // Along the windows: a wall screen with the latest finished work, sofas and a coffee counter.
  const board = { x: home.mid, y: h - WALL, front: { x: home.mid, y: h - 2.2 }, face: { x: home.mid, y: h } };
  const sofas = [], plants = [], tables = [];
  for (const [i, p] of places.entries()) {
    plants.push({ x: p.x + 0.45, y: p.y + p.h - 0.55 }, { x: p.x + p.w - 0.45, y: p.y + p.h - 0.55 });
    // A room with a row to spare gets a meeting table there.
    const spare = depth - AISLE - 0.4 - p.rows * DESK.cellD;
    if (spare > 2) tables.push({ x: p.mid - 0.9, y: 0.4 + p.rows * DESK.cellD + spare / 2 - 0.3, w: 1.8, h: 1.1 });
    if (p !== home || places.length === 1) sofas.push({ x: p.mid - 1.1 - (places.length === 1 ? 3 : 0), y: h - 1.3, w: 2.2, h: 0.85 });
    if (i) plants.push({ x: p.x - WALL / 2, y: h - 0.6 });
  }
  const counter = { x: home.mid + 2.6, y: h - 0.85, w: 1.7, h: 0.6 };
  solids.push(...sofas, counter, ...tables.map((t) => ({ x: t.x - 0.45, y: t.y - 0.45, w: t.w + 0.9, h: t.h + 0.9 })), ...plants.map((p) => ({ x: p.x - 0.22, y: p.y - 0.22, w: 0.44, h: 0.44 })));
  return { w, h, depth, wall: WALL, solids, fronts, sides, spots, rooms: places, board, sofas, tables, plants, counter, start: { x: home.mid, y: depth + 2.5 }, startFace: { x: home.mid, y: 0 } };
}

export const blocked = (map, x, y, room = 0) => map.solids.some((s) => x + FOOT + room > s.x && x - FOOT - room < s.x + s.w && y + FOOT + room > s.y && y - FOOT - room < s.y + s.h);

/** Moves one step, sliding along whatever is in the way. */
export function step(map, at, dx, dy) {
  const to = { ...at };
  // Short hops, so a slow frame can't jump through a wall.
  for (let n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), 0.01) / 0.06), i = 0; i < n; i++) {
    if (!blocked(map, to.x + dx / n, to.y)) to.x += dx / n;
    if (!blocked(map, to.x, to.y + dy / n)) to.y += dy / n;
  }
  return to;
}

const centre = (n) => n * TILE + TILE / 2;
/** The nearest standing room to a point. */
export function settle(map, { x, y }, room = 0) {
  // Outside the building, start from the nearest point inside it.
  x = Math.min(Math.max(x, 0), map.w - 0.01);
  y = Math.min(Math.max(y, 0), map.h - 0.01);
  if (!blocked(map, x, y, room)) return { x, y };
  const cx = Math.floor(x / TILE), cy = Math.floor(y / TILE), reach = Math.ceil(Math.max(map.w, map.h) / TILE);
  for (let d = 0; d <= reach; d++) {
    let best = null;
    for (let i = -d; i <= d; i++) for (const [a, b] of [[i, -d], [i, d], [-d, i], [d, i]]) {
      const p = { x: centre(cx + a), y: centre(cy + b) };
      if (p.x > 0 && p.y > 0 && p.x < map.w && p.y < map.h && !blocked(map, p.x, p.y, room) && (!best || Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y))) best = p;
    }
    if (best) return best;
  }
  return map.start;
}

/** A straight walk with a little room to spare on both sides, so nobody snags on a corner. */
function clear(map, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05);
  for (let i = 1; i < n; i++) if (blocked(map, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, SPARE)) return false;
  return true;
}

const floors = new WeakMap();
/** Which tiles can be stood on, worked out once for each floor plan. */
function floor(map) {
  let free = floors.get(map);
  if (!free) {
    const cols = Math.ceil(map.w / TILE), rows = Math.ceil(map.h / TILE);
    free = new Uint8Array(cols * rows);
    for (let i = 0; i < free.length; i++) free[i] = blocked(map, centre(i % cols), centre(Math.floor(i / cols)), SPARE) ? 0 : 1;
    floors.set(map, free);
  }
  return free;
}

/** The points to walk through to reach a place, or to get as near as the walls allow. */
export function route(map, from, goal) {
  const to = settle(map, goal);
  if (clear(map, from, to)) return [to];
  const cols = Math.ceil(map.w / TILE), rows = Math.ceil(map.h / TILE), came = new Int32Array(cols * rows).fill(-1), free = floor(map);
  const cell = (p) => Math.floor(p.y / TILE) * cols + Math.floor(p.x / TILE);
  const point = (c) => ({ x: centre(c % cols), y: centre(Math.floor(c / cols)) });
  // Start and finish can be anywhere in a tile; begin from a tile that can be stood on.
  const near = (p) => cell(settle(map, point(cell(p)), SPARE));
  const start = near(from), end = near(to), queue = [start];
  came[start] = start;
  for (let i = 0; i < queue.length && came[end] < 0; i++) {
    const c = queue[i], cx = c % cols;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, n = c + dx + dy * cols;
      if (nx < 0 || nx >= cols || n < 0 || n >= came.length || came[n] >= 0 || !free[n]) continue;
      came[n] = c;
      queue.push(n);
    }
  }
  if (came[end] < 0) return [];
  const path = [to];
  for (let c = end; c !== start; c = came[c]) path.unshift(point(c));
  path.unshift(point(start));
  // Cut the corners the tiles put in.
  const out = [];
  for (let at = from, i = 0; i < path.length;) {
    let j = path.length - 1;
    while (j > i && !clear(map, at, path[j])) j--;
    out.push(at = path[j]);
    i = j + 1;
  }
  return out;
}

/** What you're standing at and looking towards: a desk, the wall screen, or nothing. yaw 0 looks at the back wall. */
export function beside(map, at, yaw = null) {
  let best = null, far = Infinity;
  const look = (p, reach, hit) => {
    const dx = p.x - at.x, dy = p.y - at.y, d = Math.hypot(dx, dy);
    if (d > reach || d >= far || (yaw !== null && (dx * Math.sin(yaw) - dy * Math.cos(yaw)) / (d || 1) < 0.35)) return;
    far = d;
    best = hit;
  };
  map.spots.forEach((s, i) => look({ x: s.x, y: s.y + 0.7 }, 1.9, { spot: i }));
  look(map.board, 3, { board: true });
  return best;
}

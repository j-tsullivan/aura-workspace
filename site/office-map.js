// The office as a place: where rooms, walls and desks stand, and how to get around them. No drawing here, so it can be tested.
export const TILE = 20, DESK = { w: 190, h: 138, cellW: 220, cellH: 216 };
const SIDE = 24, WALL = 96, FRONT = 40, PAD = 40, DOOR = 150, HALL = 300;
const FOOT = { x: 13, y: 7 }; // half the space the walker's feet take

/** rooms: [{ id, desks: [...] }]. Every room gets at least one desk spot, so an empty room is still a room. */
export function layout(rooms) {
  const plan = rooms.map((r) => {
    const n = Math.max(1, r.desks.length), cols = n <= 4 ? 2 : n <= 6 ? 3 : n <= 16 ? 4 : 6;
    return { n, cols, rows: Math.ceil(n / cols), w: cols * DESK.cellW + PAD * 2 };
  });
  const depth = WALL + 20 + Math.max(...plan.map((p) => p.rows)) * DESK.cellH + 50;
  const w = plan.reduce((sum, p) => sum + p.w + SIDE, SIDE), h = depth + FRONT + HALL + SIDE;
  const walls = [{ x: 0, y: 0, w, h: WALL, kind: "back" }, { x: 0, y: h - SIDE, w, h: SIDE, kind: "side" }, { x: 0, y: 0, w: SIDE, h, kind: "side" }, { x: w - SIDE, y: 0, w: SIDE, h, kind: "side" }];
  const solids = [...walls], spots = [], places = [];
  let x = SIDE;
  plan.forEach((p, i) => {
    const mid = x + p.w / 2;
    for (const wall of [{ x, y: depth, w: p.w / 2 - DOOR / 2, h: FRONT, kind: "front" }, { x: mid + DOOR / 2, y: depth, w: p.w / 2 - DOOR / 2, h: FRONT, kind: "front" }]) { walls.push(wall); solids.push(wall); }
    if (i < plan.length - 1) { const wall = { x: x + p.w, y: 0, w: SIDE, h: depth + FRONT, kind: "side" }; walls.push(wall); solids.push(wall); }
    places.push({ id: rooms[i].id, x, y: WALL, w: p.w, h: depth - WALL, mid, door: { x: mid, y: depth + FRONT / 2 }, inside: { x: mid, y: depth - 26 } });
    const wide = p.n < p.cols ? p.n : p.cols;
    for (let n = 0; n < p.n; n++) {
      const left = mid - wide * DESK.cellW / 2 + (n % p.cols) * DESK.cellW + (DESK.cellW - DESK.w) / 2, top = WALL + 20 + Math.floor(n / p.cols) * DESK.cellH;
      solids.push({ x: left + 18, y: top + 92, w: DESK.w - 36, h: 42 });
      spots.push({ room: i, n, x: left, y: top, base: top + 134, front: { x: left + DESK.w / 2 + 82, y: top + 172 } }); // beside the name plate, not on it
    }
    x += p.w + SIDE;
  });
  // The notice board stands in the hall, between the first two doors.
  const bx = places.length > 1 ? places[1].x - SIDE / 2 : w / 2, by = depth + FRONT + 92;
  solids.push({ x: bx - 72, y: by - 14, w: 144, h: 14 });
  const board = { x: bx - 80, y: by - 112, w: 160, h: 112, base: by, front: { x: bx, y: by + 28 } };
  const home = places[Math.floor(places.length / 2)];
  return { w, h, depth, front: FRONT, walls, solids, spots, rooms: places, board, start: { x: home.mid, y: depth + FRONT + 120 } };
}

export const blocked = (map, x, y, room = 0) => x < FOOT.x || y < FOOT.y || map.solids.some((s) => x + FOOT.x + room > s.x && x - FOOT.x - room < s.x + s.w && y + FOOT.y + room > s.y && y - FOOT.y - room < s.y + s.h);

/** Moves one step, sliding along whatever is in the way. */
export function step(map, at, dx, dy) {
  const to = { ...at };
  // Short hops, so a slow frame can't jump through a wall.
  for (let n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), 1) / 6), i = 0; i < n; i++) {
    if (!blocked(map, to.x + dx / n, to.y)) to.x += dx / n;
    if (!blocked(map, to.x, to.y + dy / n)) to.y += dy / n;
  }
  return to;
}

const centre = (n) => n * TILE + TILE / 2;
/** The nearest standing room to a point. */
function free(map, { x, y }, room = 0) {
  if (!blocked(map, x, y, room)) return { x, y };
  const cx = Math.floor(x / TILE), cy = Math.floor(y / TILE), reach = Math.ceil(Math.max(map.w, map.h) / TILE);
  for (let d = 0; d <= reach; d++) {
    let best = null;
    for (let i = -d; i <= d; i++) for (const [a, b] of [[i, -d], [i, d], [-d, i], [d, i]]) {
      const p = { x: centre(cx + a), y: centre(cy + b) };
      if (p.x < map.w && p.y < map.h && !blocked(map, p.x, p.y, room) && (!best || Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y))) best = p;
    }
    if (best) return best;
  }
  return map.start;
}
export const settle = free;

const SPARE = 4;
/** A straight walk with a little room to spare on both sides, so nobody snags on a corner. */
function clear(map, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
  for (let i = 1; i < n; i++) if (blocked(map, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, SPARE)) return false;
  return true;
}

/** The points to walk through to reach a place, or to get as near as the walls allow. */
export function route(map, from, goal) {
  const to = free(map, goal);
  if (clear(map, from, to)) return [to];
  const cols = Math.ceil(map.w / TILE), rows = Math.ceil(map.h / TILE), came = new Int32Array(cols * rows).fill(-1);
  const cell = (p) => Math.floor(p.y / TILE) * cols + Math.floor(p.x / TILE);
  const point = (c) => ({ x: centre(c % cols), y: centre(Math.floor(c / cols)) });
  // Start and finish can be anywhere in a tile; begin from a tile that can be stood on.
  const near = (p) => cell(free(map, point(cell(p)), SPARE));
  const start = near(from), end = near(to), queue = [start];
  came[start] = start;
  for (let i = 0; i < queue.length && came[end] < 0; i++) {
    const c = queue[i], cx = c % cols;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, n = c + dx + dy * cols;
      if (nx < 0 || nx >= cols || n < 0 || n >= came.length || came[n] >= 0 || blocked(map, point(n).x, point(n).y, SPARE)) continue;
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

/** What the walker is close enough to look at: a desk, the notice board, or nothing. */
export function beside(map, at, reach = 64) {
  let best = null, far = reach;
  // Anywhere along the front counts, not just the middle.
  const look = (x, y, half, hit) => { const d = Math.hypot(Math.max(0, Math.abs(x - at.x) - half), y - at.y); if (d < far) { far = d; best = hit; } };
  map.spots.forEach((s, i) => look(s.x + DESK.w / 2, s.front.y, 82, { spot: i }));
  look(map.board.front.x, map.board.front.y, 60, { board: true });
  return best;
}

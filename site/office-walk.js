// Walking around the office in first person. It only moves and draws; what each desk says comes from office.js.
import { SCREENS, TONES, VIEW, bubble, building, chair, desk, deskSign, doorSign, jobScreen, murals, outside, person, stepScreen, wallName, wallScreen } from "./office-art.js";
import { Shape, painter, shift, times, turnX, turnY, turnZ } from "./office-gl.js";
import { HIGH, beside, layout, route, settle, step } from "./office-map.js";

const WALK = 2.9, RUN = 5.2, TURN = 2.1, EYE = 1.58;
const KEYS = { ArrowUp: [1, 0, 0], KeyW: [1, 0, 0], ArrowDown: [-1, 0, 0], KeyS: [-1, 0, 0], KeyA: [0, -1, 0], KeyD: [0, 1, 0], ArrowLeft: [0, 0, -1], ArrowRight: [0, 0, 1] };
const towards = (a, b) => Math.atan2(b.x - a.x, a.y - b.y);
const nearer = (t) => Math.atan2(Math.sin(t), Math.cos(t));
function el(tag, cls, ...kids) { const n = document.createElement(tag); n.className = cls; n.append(...kids); return n; }

/**
 * stage: the box it fills. card(hit) returns what to show for the desk or screen you're standing at.
 * Returns { update(rooms, notes), show(on), goTo(roomId) }, or null where the browser can't draw 3D.
 * rooms: [{ id, name, tone, sign, desks: [{ name, job, look, label, line, doing, steps, art }] }]
 */
export function walkView(stage, card, lost) {
  const canvas = document.createElement("canvas"), paint = painter(canvas);
  if (!paint) return null;
  const touch = matchMedia("(pointer: coarse)").matches, still = matchMedia("(prefers-reduced-motion: reduce)");
  const panel = el("div", "panel"), hint = el("p", "hint", touch ? "Tap a desk or the floor to walk there. Drag to look around." : "Walk with WASD or the arrow keys, drag to look around, or click a desk to walk up to it. Shift runs.");
  panel.setAttribute("aria-live", "polite");
  panel.hidden = true;
  canvas.setAttribute("aria-hidden", "true");
  stage.append(canvas, panel, hint);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); on = false; lost?.(); });

  const held = new Set(), tapped = new Set(), seat = paint.mesh(chair()), people = new Map(), ask = { waiting: paint.picture(bubble()), finished: paint.picture(bubble(true)), mesh: paint.mesh(new Shape().picture(0, 0, 0, 0.3, 0.375)) };
  let map = null, shape = "", rooms = [], noted = "", at = null, yaw = 0, pitch = -0.03, path = [], after = null, steer = false, on = false, frame = 0, last = 0, drew = 0, hit = null, bob = 0;
  let world = null, walls = [], seats = [], doors = [], board = null, views = [];

  function build() {
    for (const m of [...walls.map((m) => m.mesh), ...views.map((v) => v.mesh), world?.solid, world?.clear, board?.mesh, ...seats.map((s) => s.mesh), ...doors.flatMap((d) => [d.low, d.high])]) m?.free();
    for (const t of [...walls.map((m) => m.tex), ...views.map((v) => v.tex), board?.tex, ...seats.flatMap((s) => s.tex), ...doors.flatMap((d) => d.tex)]) if (t) paint.forget(t);
    map = layout(rooms);
    const made = building(map, rooms.map((r) => r.tone));
    map.spots.forEach((s) => desk(made.solid, made.clear, s, rooms[s.room].tone, s.room * 3 + s.n));
    world = { solid: paint.mesh(made.solid), clear: paint.mesh(made.clear) };
    walls = murals(map, rooms.map((r) => r.tone)).map((m) => ({ tex: paint.picture(m.sheet), mesh: paint.mesh(m.shape) }));
    seats = map.spots.map((s) => ({ json: "", tex: [], mesh: null, look: "closed", spot: s }));
    for (const s of seats) {
      const { x, y } = s.spot, pictures = [new Shape().picture(x, 1.625, y + 0.028, 1.46, 0.335)];
      for (const q of SCREENS) pictures.push(new Shape().picture(x + q.x, q.y, y + q.z, q.w, q.h, q.turn));
      s.parts = pictures.map((p) => paint.mesh(p));
      s.mesh = { free: () => s.parts.forEach((p) => p.free()) };
    }
    doors = map.rooms.map((r) => ({ json: "", tex: [], low: paint.mesh(new Shape().picture(r.mid, 2.55, map.depth + 0.075, 2.57, 0.42)), high: paint.mesh(new Shape().picture(r.mid, 2.4, map.wall + 0.04, 3, 0.527)) }));
    board = { tex: null, mesh: paint.mesh(new Shape().picture(map.board.x, 1.67, map.h - map.wall - 0.105, 3.36, 1.417, Math.PI)) };
    // Seen from inside, the left half of the view is on the far side of x.
    views = outside(map.w).map((half, i) => ({ tex: paint.picture(half), mesh: paint.mesh(new Shape().picture(map.w * (i ? 0.25 : 0.75), 1.55, map.h - 0.02, map.w / 2, VIEW, Math.PI)) }));
    noted = "";
  }
  const figure = (n, look) => {
    const key = `${n % 120} ${look}`;
    if (!people.has(key)) people.set(key, Object.fromEntries(Object.entries(person(n, look)).map(([k, s]) => [k, paint.mesh(s)])));
    return people.get(key);
  };

  function update(next, notes) {
    if (paint.lost()) return;
    const key = JSON.stringify(next.map((r) => [r.id, r.desks.map((d) => d.name)])), old = map && at ? { ...at } : null, where = map;
    rooms = next;
    if (key !== shape) {
      shape = key;
      build();
      // Somebody moved in or out: keep standing in the same room or hall if there is one.
      const was = old ? where.rooms.findIndex((r) => old.x >= r.x && old.x <= r.x + r.w && old.y < where.depth) : -1;
      at = !old ? { ...map.start } : settle(map, was >= 0 && map.rooms[was] ? { x: map.rooms[was].x + old.x - where.rooms[was].x, y: Math.min(old.y, map.depth - 0.5) } : { x: Math.min(old.x, map.w - 0.6), y: old.y - where.depth + map.depth });
      path = [];
    }
    rooms.forEach((r, i) => {
      const json = JSON.stringify([r.name, r.sign, r.tone]);
      if (doors[i].json === json) return;
      doors[i].json = json;
      doors[i].tex = [paint.picture(doorSign(r, r.tone), doors[i].tex[0]), paint.picture(wallName(r, r.tone), doors[i].tex[1])];
    });
    for (const s of seats) {
      const r = rooms[s.spot.room], d = r.desks[s.spot.n] ?? { name: "Free desk", job: "", look: "closed", label: "Not live yet", line: "", steps: [], art: 0 }, json = JSON.stringify(d);
      if (s.json === json) continue;
      s.json = json;
      s.look = d.look;
      s.art = d.art;
      s.tex = [deskSign(d), stepScreen(d), jobScreen(d, r.tone)].map((c, i) => paint.picture(c, s.tex[i]));
    }
    const words = JSON.stringify(notes);
    if (noted !== words) { noted = words; board.tex = paint.picture(wallScreen(notes), board.tex); }
    hit = undefined; // its card may say something new
    wake();
  }

  function place() {
    const now = beside(map, at, yaw);
    if (hit !== undefined && JSON.stringify(now) === JSON.stringify(hit)) return;
    hit = now;
    const spot = hit?.board ? null : map.spots[hit?.spot], body = hit && card(spot ? { room: spot.room, desk: spot.n } : { board: true });
    panel.hidden = !body;
    if (body) panel.replaceChildren(...[body].flat());
  }

  function draw(now) {
    const ratio = Math.min(devicePixelRatio || 1, 2), w = Math.round(stage.clientWidth * ratio), h = Math.round(stage.clientHeight * ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const t = still.matches ? 0 : now / 1000;
    paint.see(false);
    paint.start(w, h, [at.x, EYE + Math.sin(bob * 7) * 0.016, at.y], yaw, pitch, lens());
    paint.draw(world.solid);
    for (const v of views) paint.draw(v.mesh, undefined, v.tex);
    for (const m of walls) paint.draw(m.mesh, undefined, m.tex);
    if (board.tex) paint.draw(board.mesh, undefined, board.tex);
    for (const d of doors) paint.draw(d.low, undefined, d.tex[0]);
    for (const [i, s] of seats.entries()) {
      s.parts.forEach((m, k) => paint.draw(m, undefined, s.tex[k]));
      const waiting = s.look === "waiting", here = s.look !== "closed" && s.look !== "quiet";
      const base = times(shift(s.spot.x, 0, s.spot.y + (waiting ? 1.22 : 1.06)), turnY(waiting ? -2.5 : here ? 0 : 0.5));
      paint.draw(seat, base);
      if (!here) continue;
      const f = figure(s.art, s.look), p = t + i * 1.7, hinge = (x, y, z, turn) => times(base, times(shift(x, y, z), times(turn, shift(-x, -y, -z))));
      paint.draw(f.body, base);
      paint.draw(f.head, hinge(0, 1.13, 0.02, s.look === "working" ? times(turnY(Math.sin(p * 0.5) * 0.28), turnX(-0.06 + Math.sin(p * 1.3) * 0.03)) : s.look === "background" ? times(turnY(-0.24 + Math.sin(p * 0.6) * 0.05), turnX(-0.05 + Math.sin(p * 0.45) * 0.02)) : times(turnY(Math.sin(p * 0.35) * 0.4), turnX(0.04))));
      paint.draw(f.left, s.look === "working" ? hinge(-0.18, 0.97, 0.03, turnX(Math.max(0, Math.sin(p * 11)) * 0.045)) : base);
      paint.draw(f.right, s.look === "working" ? hinge(0.18, 0.97, 0.03, turnX(Math.max(0, Math.sin(p * 11 + 2.6)) * 0.045)) : waiting ? hinge(0.18, 0.97, 0.03, turnZ(Math.sin(p * 4) * 0.14)) : base);
    }
    paint.see(true);
    for (const d of doors) paint.draw(d.high, undefined, d.tex[1]);
    paint.draw(world.clear);
    for (const s of seats) if (ask[s.look]) paint.draw(ask.mesh, times(shift(s.spot.x - (s.look === "waiting" ? 0.3 : 0.58), 2.1 + Math.sin(t * 2.4) * 0.04, s.spot.y + 0.9), turnY(-yaw)), ask[s.look]);
  }
  const lens = () => stage.clientHeight > stage.clientWidth ? 1.25 : 1.05;

  function tick(now) {
    frame = 0;
    if (!on || !map || document.hidden) return;
    const dt = Math.min(0.5, Math.max(0.001, (now - last) / 1000));
    last = now;
    let go = 0, side = 0, turn = 0, moving = false;
    for (const k of new Set([...held, ...tapped])) if (KEYS[k]) { go += KEYS[k][0]; side += KEYS[k][1]; turn += KEYS[k][2]; }
    tapped.clear();
    if (turn) { yaw += turn * TURN * dt; path = []; after = null; moving = true; }
    let far = (held.has("Shift") || path.length ? RUN : WALK) * dt;
    if (go || side) {
      const size = Math.hypot(go, side), a = go / size * far, b = side / size * far;
      path = []; after = null; moving = true; bob += dt;
      at = step(map, at, Math.sin(yaw) * a + Math.cos(yaw) * b, -Math.cos(yaw) * a + Math.sin(yaw) * b);
    }
    // A slow frame can cover more than one stretch of the path. Slow down for the last metre.
    if (path.length === 1) far *= Math.min(1, 0.35 + Math.hypot(path[0].x - at.x, path[0].y - at.y) / 1.5);
    while (path.length && far > 0.0005) {
      moving = true;
      const to = path[0], x = to.x - at.x, y = to.y - at.y, left = Math.hypot(x, y), part = Math.min(1, far / (left || 1)), from = at;
      at = step(map, at, x * part, y * part);
      far -= left;
      if (part === 1) path.shift();
      else if (at.x === from.x && at.y === from.y) path = []; // something is in the way after all
      if (!path.length) bob = 0;
    }
    if (path.length) bob += dt;
    // Look where you're going, and at what you came for. Dragging takes the head back.
    const aim = steer ? null : path.length ? (Math.hypot(path[0].x - at.x, path[0].y - at.y) > 0.3 ? towards(at, path[0]) : null) : after ? towards(at, after) : null;
    if (aim !== null) {
      const d = nearer(aim - yaw), ease = 1 - Math.exp(-dt * 6);
      yaw += d * ease;
      pitch += ((path.length ? -0.03 : after.pitch ?? -0.03) - pitch) * ease;
      if (!path.length && Math.abs(d) < 0.004) after = null;
      moving = true;
    }
    if (moving) hint.hidden = true;
    place();
    // Standing still, the office only needs a few pictures a second, which leaves the computer for the game.
    if (moving || looked || now - drew > 60 || hit === undefined) { looked = false; drew = now; draw(now); }
    frame = requestAnimationFrame(tick);
  }
  let looked = true;
  function wake() { looked = true; if (on && map && !frame && !document.hidden) { last = performance.now() - 16; frame = requestAnimationFrame(tick); } }
  function walkTo(p, face = null) { steer = false; path = route(map, at, p); after = face; wake(); }
  const toDesk = (i) => walkTo(map.spots[i].front, { ...map.spots[i].face, pitch: -0.13 });

  const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
  addEventListener("keydown", (e) => {
    if (e.key === "Shift") held.add("Shift");
    if (!on || !KEYS[e.code] || e.ctrlKey || e.altKey || e.metaKey || typing()) return;
    e.preventDefault();
    if (!held.has(e.code)) { held.add(e.code); tapped.add(e.code); steer = false; wake(); }
  });
  addEventListener("keyup", (e) => held.delete(e.key === "Shift" ? "Shift" : e.code));
  addEventListener("blur", () => held.clear());
  document.addEventListener("visibilitychange", wake);

  /** What is under the pointer: a desk, the wall screen, or a place on the floor. */
  function under(e) {
    const r = canvas.getBoundingClientRect(), f = Math.tan(lens() / 2), u = ((e.clientX - r.left) / r.width * 2 - 1) * f * r.width / r.height, v = (1 - (e.clientY - r.top) / r.height * 2) * f;
    const up = v * Math.cos(pitch) + Math.sin(pitch), ahead = Math.cos(pitch) - v * Math.sin(pitch);
    const ray = { x: Math.sin(yaw) * ahead + Math.cos(yaw) * u, y: -Math.cos(yaw) * ahead + Math.sin(yaw) * u, up };
    const cross = (b, low, high) => { let a = 0, z = Infinity; for (const [o, d, lo, hi] of [[at.x, ray.x, b.x, b.x + b.w], [at.y, ray.y, b.y, b.y + b.h], [EYE, ray.up, low, high]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return Infinity; continue; } const p = (lo - o) / d, q = (hi - o) / d; a = Math.max(a, Math.min(p, q)); z = Math.min(z, Math.max(p, q)); } return a <= z ? a : Infinity; };
    const wall = Math.min(...map.sides.map((s) => cross(s, 0, HIGH)), Infinity);
    let best = wall, found = null;
    map.spots.forEach((s, i) => { const d = Math.min(cross({ x: s.x - 1, y: s.y - 0.05, w: 2, h: 1.5 }, 0, 1.36), cross({ x: s.x - 0.76, y: s.y - 0.05, w: 1.52, h: 0.1 }, 1.36, 1.85), rooms[s.room].desks[s.n] ? cross({ x: s.x - 0.25, y: s.y + 0.85, w: 0.5, h: 0.5 }, 1.3, 2.3) : Infinity); if (d < best) { best = d; found = { desk: i }; } });
    if (cross({ x: map.board.x - 1.75, y: map.h - 0.3, w: 3.5, h: 0.3 }, 0.9, 2.45) < best) return { board: true };
    const ground = ray.up < -0.01 ? EYE / -ray.up : Infinity;
    if (found && best < ground) return found;
    const reach = Math.min(ground, 9, wall - 0.4);
    return { x: at.x + ray.x * reach, y: at.y + ray.y * reach };
  }
  let press = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!map || e.button) return;
    stage.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    press = { x: e.clientX, y: e.clientY, far: 0 };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!press) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y, size = lens() / stage.clientHeight;
    press.far += Math.abs(dx) + Math.abs(dy);
    press.x = e.clientX; press.y = e.clientY;
    if (press.far < 8) return;
    steer = true; after = null; hint.hidden = true;
    yaw -= dx * size * 1.25;
    pitch = Math.max(-0.9, Math.min(0.7, pitch + dy * size * 1.25));
    wake();
  });
  canvas.addEventListener("pointerup", (e) => {
    const tap = press && press.far < 8;
    press = null;
    if (!tap) return;
    const p = under(e);
    if (p.board) walkTo(map.board.front, map.board.face); else if (p.desk !== undefined) toDesk(p.desk); else walkTo(p);
  });
  canvas.addEventListener("pointercancel", () => { press = null; });
  new ResizeObserver(wake).observe(stage);

  return {
    update, tones: TONES,
    show(want) { on = want; stage.hidden = !want; if (!want) { held.clear(); path = []; } else { hit = undefined; wake(); } },
    goTo(id) { const r = map?.rooms[rooms.findIndex((x) => x.id === id)]; if (r) walkTo(r.inside, r.faceInside); },
  };
}

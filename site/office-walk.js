// The walk-around view. It only moves and draws; what each desk says comes from office.js.
import { creature, plant, walker } from "./office-art.js";
import { DESK, beside, layout, route, settle, step } from "./office-map.js";

const NS = "http://www.w3.org/2000/svg", SPEED = 270;
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };

function el(tag, cls, ...kids) { const n = document.createElement(tag); n.className = cls; n.append(...kids); return n; }
function s(tag, props, ...kids) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); n.append(...kids); return n; }
const put = (node, x, y, w, h, z) => { Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, ...(h && { height: `${h}px` }), ...(z !== undefined && { zIndex: Math.round(z) }) }); return node; };

/**
 * stage: the box it fills. card(hit, rooms) returns what to show for the desk or board you're standing at.
 * Returns { update(rooms), show(on), goTo(roomId) }. rooms: [{ id, name, tone, sign, desks: [{ name, look, label, art, json }] }]
 */
export function walkView(stage, card) {
  const world = el("div", "world"), panel = el("div", "panel"), hint = el("p", "hint", matchMedia("(pointer: coarse)").matches ? "Tap where you want to go" : "Walk with the arrow keys or WASD, or click where you want to go");
  const me = el("div", "me", walker());
  panel.setAttribute("aria-live", "polite");
  panel.hidden = true;
  stage.append(world, panel, hint);
  const held = new Set(), tapped = new Set(); // a quick tap can be over before the next frame
  let map = null, shape = "", rooms = [], nodes = [], at = null, path = [], on = false, frame = 0, last = 0, scale = 1, hit = null, boardNode = null, pressed = false;

  function build() {
    map = layout(rooms);
    put(world, 0, 0, map.w, map.h);
    const back = s("svg", { viewBox: `0 0 ${map.w} ${map.h}`, class: "ground", "aria-hidden": "true" });
    back.append(s("defs", {},
      s("pattern", { id: "planks", width: 180, height: 48, patternUnits: "userSpaceOnUse" }, s("rect", { width: 180, height: 48, class: "plank" }), s("path", { d: "M0 0H180M0 24H180M40 0V24M130 24V48", class: "seam" })),
      s("pattern", { id: "flags", width: 96, height: 72, patternUnits: "userSpaceOnUse" }, s("rect", { width: 96, height: 72, class: "flag" }), s("path", { d: "M0 0H96M0 36H96M30 0V36M78 36V72", class: "seam" })),
      s("pattern", { id: "bricks", width: 62, height: 32, patternUnits: "userSpaceOnUse" }, s("rect", { width: 62, height: 32, class: "brick" }), s("path", { d: "M0 0H62M0 16H62M16 0V16M46 16V32", class: "mortar" }))),
      s("rect", { width: map.w, height: map.h, fill: "url(#flags)" }));
    map.rooms.forEach((r, i) => {
      back.append(s("g", { class: `who-${rooms[i].tone}` },
        s("rect", { x: r.x, y: r.y, width: r.w, height: r.h + map.front, fill: "url(#planks)" }),
        s("rect", { x: r.x + 34, y: r.y + 34, width: r.w - 68, height: r.h - 62, rx: 14, class: "rug" }),
        s("rect", { x: r.mid - 62, y: r.y + r.h - 22, width: 124, height: 84, rx: 6, class: "mat" })));
    });
    back.append(s("rect", { x: 60, y: map.depth + map.front + 150, width: map.w - 120, height: 92, rx: 16, class: "runner" }));
    for (const w of map.walls) back.append(s("g", {}, s("rect", { x: w.x, y: w.y, width: w.w, height: w.h, fill: "url(#bricks)", class: `w-${w.kind}` }), s("rect", { x: w.x, y: w.y, width: w.w, height: 7, class: "cap" }), w.kind === "back" ? s("rect", { x: w.x, y: w.y + w.h - 8, width: w.w, height: 8, class: "skirting" }) : ""));
    map.rooms.forEach((r, i) => {
      const g = s("g", { class: `who-${rooms[i].tone}` });
      for (const x of [r.x + 46, r.x + r.w - 46]) g.append(s("path", { d: `M${x - 17} 16H${x + 17}V74L${x} 60L${x - 17} 74Z`, class: "banner" }), s("path", { d: `M${x} 28L${x + 7} 38L${x} 48L${x - 7} 38Z`, class: "crest" }));
      back.append(g);
    });
    world.replaceChildren(back);
    map.rooms.forEach((r, i) => {
      const high = put(el("div", `sign who-${rooms[i].tone}`, el("b", ""), el("span", "")), r.mid - 160, 14, 320, 0, 1);
      const low = put(el("div", `doorsign who-${rooms[i].tone}`, el("b", "")), r.mid + 82, map.depth + 7, 170, 0, map.depth + map.front);
      world.append(high, low);
      rooms[i].signs = [high, low];
    });
    nodes = map.spots.map((spot) => {
      const node = put(el("div", ""), spot.x, spot.y, DESK.w, 0, spot.base);
      world.append(node);
      return { node, json: "" };
    });
    boardNode = put(el("div", "stand", el("div", "pins", el("i", ""), el("i", ""), el("i", ""), el("i", "")), el("b", "", "Notice board")), map.board.x, map.board.y, map.board.w, map.board.h, map.board.base);
    world.append(boardNode);
    for (const [x, y] of [[62, map.h - 48], [map.w - 62, map.h - 48], ...map.rooms.slice(1).map((r) => [r.x - 12, map.h - 48])]) world.append(put(el("div", "plant", plant()), x - 30, y - 74, 60, 78, y));
    world.append(me);
  }

  function update(next) {
    const key = JSON.stringify(next.map((r) => [r.id, r.desks.map((d) => d.name)]));
    const old = map && at ? { ...at } : null, where = map;
    rooms = next;
    if (key !== shape) {
      shape = key;
      build();
      // Somebody moved in or out: keep standing in the same room or hall if there is one.
      const was = old && where.rooms.findIndex((r) => old.x >= r.x && old.x <= r.x + r.w && old.y < where.depth);
      at = !old ? map.start : settle(map, was >= 0 && map.rooms[was] ? { x: map.rooms[was].x + old.x - where.rooms[was].x, y: old.y } : { x: Math.min(old.x, map.w - 60), y: old.y - where.depth + map.depth });
      path = [];
    } else map.rooms.forEach((r, i) => { rooms[i].signs = signs[i]; });
    signs = rooms.map((r) => r.signs);
    rooms.forEach((r) => {
      r.signs[0].firstChild.textContent = r.signs[1].firstChild.textContent = r.name;
      r.signs[0].lastChild.textContent = r.sign;
    });
    map.spots.forEach((spot, i) => {
      const d = rooms[spot.room].desks[spot.n] ?? { name: "No desks yet", look: "closed", label: "Not live", art: spot.room, empty: true }, json = JSON.stringify([d.name, d.look, d.label, d.art]);
      if (nodes[i].json === json) return;
      nodes[i].json = json;
      nodes[i].node.className = `spot ${d.look} who-${rooms[spot.room].tone}${d.empty ? " empty-spot" : ""}`;
      nodes[i].node.replaceChildren(creature(d.art, d.look), el("div", "plate", el("b", "", d.name), el("span", "", d.label)));
    });
    hit = undefined; // its card may say something new
    place();
  }
  let signs = [];

  function place() {
    if (!on || !map) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    scale = w < 600 ? 0.8 : 1;
    const along = (size, all, p) => all * scale <= size ? (size - all * scale) / 2 : Math.min(0, Math.max(size - all * scale, size / 2 - p * scale));
    world.style.transform = `translate(${Math.round(along(w, map.w, at.x))}px, ${Math.round(along(h, map.h, at.y - 30))}px) scale(${scale})`;
    me.style.transform = `translate(${at.x - 27}px, ${at.y - 68}px)`;
    me.style.zIndex = Math.round(at.y);
    const now = beside(map, at), same = hit !== undefined && JSON.stringify(now) === JSON.stringify(hit);
    if (same) return;
    hit = now;
    nodes.forEach((n, i) => n.node.classList.toggle("near", hit?.spot === i));
    boardNode.classList.toggle("near", Boolean(hit?.board));
    const spot = hit && !hit.board && map.spots[hit.spot];
    panel.hidden = !hit;
    if (hit) { const body = card(spot ? { room: spot.room, desk: spot.n } : { board: true }); if (body) panel.replaceChildren(...[body].flat()); else panel.hidden = true; }
  }

  function tick(now) {
    frame = 0;
    let far = SPEED * Math.min(0.5, (now - last) / 1000 || 0.016), dx = 0, dy = 0, moving = false;
    last = now;
    for (const k of new Set([...held, ...tapped])) { dx += KEYS[k][0]; dy += KEYS[k][1]; }
    tapped.clear();
    if (dx || dy) {
      path = [];
      moving = true;
      const size = Math.hypot(dx, dy);
      at = step(map, at, dx / size * far, dy / size * far);
      if (dx) me.classList.toggle("left", dx < 0);
    }
    // A slow frame can cover more than one stretch of the path.
    while (path.length && far > 0.01) {
      moving = true;
      const to = path[0], x = to.x - at.x, y = to.y - at.y, left = Math.hypot(x, y), go = Math.min(1, far / (left || 1)), from = at;
      at = step(map, at, x * go, y * go);
      if (Math.abs(x) > 2) me.classList.toggle("left", x < 0);
      far -= left;
      if (go === 1) path.shift();
      else if (at.x === from.x && at.y === from.y) path = []; // something is in the way after all
    }
    me.classList.toggle("walking", moving);
    if (moving) hint.hidden = true;
    place();
    if (moving) wake();
  }
  function wake() { if (on && !frame) { frame = requestAnimationFrame(tick); } }
  function start() { if (!frame) last = performance.now() - 16; wake(); }
  function walkTo(p) { path = route(map, at, p); start(); }

  const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
  addEventListener("keydown", (e) => {
    if (!on || !KEYS[e.code] || e.ctrlKey || e.altKey || e.metaKey || typing()) return;
    e.preventDefault();
    if (!held.has(e.code)) { held.add(e.code); tapped.add(e.code); start(); }
  });
  addEventListener("keyup", (e) => held.delete(e.code));
  addEventListener("blur", () => held.clear());

  const spotAt = (e) => { const r = world.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; };
  stage.addEventListener("pointerdown", (e) => {
    if (!map || e.button || panel.contains(e.target)) return;
    const p = spotAt(e), i = map.spots.findIndex((s) => p.x >= s.x && p.x <= s.x + DESK.w && p.y >= s.y + 10 && p.y <= s.y + 184), b = map.board;
    const onBoard = p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    stage.focus({ preventScroll: true });
    if (i >= 0 || onBoard) return walkTo(i >= 0 ? map.spots[i].front : b.front);
    pressed = true;
    stage.setPointerCapture(e.pointerId);
    walkTo(p);
  });
  // Keep pressing and the walker follows your finger.
  let steered = 0;
  stage.addEventListener("pointermove", (e) => { if (pressed && performance.now() - steered > 120) { steered = performance.now(); walkTo(spotAt(e)); } });
  for (const t of ["pointerup", "pointercancel"]) stage.addEventListener(t, () => { pressed = false; });
  new ResizeObserver(place).observe(stage);

  return {
    update,
    show(want) { on = want; stage.hidden = !want; if (!want) { held.clear(); path = []; } else { hit = undefined; place(); } },
    goTo(id) { const r = map?.rooms[rooms.findIndex((x) => x.id === id)]; if (r) walkTo(r.inside); },
  };
}

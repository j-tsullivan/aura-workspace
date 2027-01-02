// Everything the office is made of: building, furniture, people, and the words on signs and screens. All drawn here.
import { SURFACE, Shape, rgb } from "./office-gl.js";
import { HIGH } from "./office-map.js";

export const TONES = ["#d9882b", "#2878d8", "#8a55cf", "#2c9a5a", "#d65a34"];
export const LAMPS = { working: "#2fbf71", background: "#35b8cb", finished: "#a9bf66", waiting: "#ffb020", idle: "#6fa8dc", closed: "#8a94a0", quiet: "#8a94a0" };
const TRIM = "#232c36", WALL = "#64727f", DARK = "#171d24", WOODS = ["#7a5a3f", "#8f6b4a", "#a37c56", "#6b4f38", "#94734f"];
const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");

/* ---------- the building ---------- */

/** A straight bar between two points at the same height. */
function bar(s, [x1, z1], [x2, z2], y, wide, high, hex, surface = 0) {
  const long = Math.hypot(x2 - x1, z2 - z1), nx = -(z2 - z1) / long * wide / 2, nz = (x2 - x1) / long * wide / 2, k = rgb(hex);
  const p = [[x1 + nx, z1 + nz], [x2 + nx, z2 + nz], [x2 - nx, z2 - nz], [x1 - nx, z1 - nz]], at = (i, h) => [p[i][0], y + h, p[i][1]];
  for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); s.quad(at(i, 0), at((i + 1) % 4, 0), at((i + 1) % 4, high), at(i, high), [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], k, surface); }
  s.quad(at(0, 0), at(1, 0), at(2, 0), at(3, 0), [0, -1, 0], k, surface).quad(at(0, high), at(1, high), at(2, high), at(3, high), [0, 1, 0], k, surface);
}
/** A hanging light: a slim dark bar, lit from below, on two wires. */
function lamp(s, a, b, y = 2.84) {
  bar(s, a, b, y, 0.11, 0.07, DARK);
  bar(s, a, b, y - 0.012, 0.08, 0.014, "#fff1d6", SURFACE.glow);
  for (const t of [0.15, 0.85]) s.box(a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t, 0.008, HIGH - y, 0.008, DARK);
}
/** A round air duct with its seams. */
function duct(s, a, b, r = 0.17) {
  s.limb(a, b, r, r, "#7f8a95", 14);
  const long = Math.hypot(...b.map((v, i) => v - a[i])), n = Math.floor(long / 0.9);
  for (let i = 1; i < n; i++) { const c = a.map((v, k) => v + (b[k] - v) * i / n), d = b.map((v, k) => (v - a[k]) / long * 0.012); s.limb(c.map((v, k) => v - d[k]), c.map((v, k) => v + d[k]), r + 0.008, r + 0.008, "#6a747e", 14); }
}

/** Returns { solid, clear }: what you can't see through, and the glass and shadows drawn after it. */
export function building(map, tones) {
  const solid = new Shape(), clear = new Shape(), { w, h, depth, wall } = map;
  const flat = (x, y, z, sx, sz, hex, s) => solid.box(x + sx / 2, y, z + sz / 2, sx, 0.01, sz, hex, s);
  const upright = (r, y, high, hex, s = 0) => solid.box(r.x + r.w / 2, y, r.y + r.h / 2, r.w, high, r.h, hex, s);
  flat(0, -0.01, depth, w, h - depth, "#8a6a4c", SURFACE.tiles);
  flat(0, HIGH, 0, w, h, "#3b444e", SURFACE.ceiling);
  const outer = [{ x: 0, y: 0, w, h: wall }, { x: 0, y: 0, w: wall, h }, { x: w - wall, y: 0, w: wall, h }, ...map.sides];
  for (const r of outer) { upright(r, 0, HIGH, WALL, SURFACE.wall); solid.box(r.x + r.w / 2, 0, r.y + r.h / 2, r.w + 0.03, 0.1, r.h + 0.03, TRIM); }
  // Steel beams under the roof, and a duct down the hall.
  for (let x = 2; x < w; x += 4.2) solid.box(x, HIGH - 0.16, h / 2, 0.12, 0.16, h, "#2c343d");
  duct(solid, [0.1, 2.98, depth + 0.95], [w - 0.1, 2.98, depth + 0.95]);

  map.rooms.forEach((r, i) => {
    const tone = TONES[tones[i]];
    flat(r.x, -0.01, 0, r.w, depth, mix("#46525f", tone, 0.14), SURFACE.carpet);
    duct(solid, [r.x + 0.1, 3.02, depth * 0.36], [r.x + r.w - 0.1, 3.02, depth * 0.36], 0.14);
    for (let z = 1.35; z < depth - 0.6; z += 2.5) for (const k of [0.27, 0.73]) lamp(solid, [r.x + r.w * k - 0.95, z], [r.x + r.w * k + 0.95, z]);
    // Above the door: the sign's band, then wood up to the roof.
    solid.box(r.mid, 2.3, depth, r.w, 0.5, 0.14, TRIM).box(r.mid, 2.27, depth, r.w, 0.035, 0.16, tone);
    for (let x = r.x, n = i; x < r.x + r.w - 0.01; n++) { const long = Math.min(0.7 + (n * 7 % 5) * 0.14, r.x + r.w - x); for (let k = 0; k < 3; k++) solid.box(x + long / 2, 2.8 + k * 0.167, depth, long, 0.167, 0.12, WOODS[(n * 3 + k * 2) % 5]); x += long; }
    for (const s of [-1, 1]) solid.box(r.mid + s * (r.door / 2 + 0.03), 0, depth, 0.07, 2.3, 0.15, TRIM);
  });
  for (const f of map.fronts) {
    upright(f, 0, 0.85, "#566472", SURFACE.wall);
    solid.box(f.x + f.w / 2, 0.85, depth, f.w, 0.05, 0.15, TRIM).box(f.x + f.w / 2, 0, depth, f.w, 0.1, 0.15, TRIM);
    const n = Math.max(1, Math.round(f.w / 1.3));
    for (let i = 0; i <= n; i++) solid.box(f.x + f.w * i / n, 0.9, depth, 0.045, 1.4, 0.08, TRIM);
    clear.quad([f.x, 0.9, depth], [f.x + f.w, 0.9, depth], [f.x + f.w, 2.3, depth], [f.x, 2.3, depth], [0, 0, 1], [0.55, 0.68, 0.78], SURFACE.glass);
  }
  // Lights zigzag along the hall.
  for (let x = 0.9, n = 0; x + 1.9 < w - 0.5; x += 1.95, n++) lamp(solid, [x, depth + (n % 2 ? 3 : 2.1)], [x + 1.9, depth + (n % 2 ? 2.1 : 3)]);

  // The window wall: a sill, a beam, posts, and the view goes in between as a picture.
  const back = h - wall;
  solid.box(w / 2, 0, h - wall / 2, w, 0.55, wall, WALL, SURFACE.wall).box(w / 2, 0.55, back - 0.03, w, 0.05, 0.22, WOODS[1]).box(w / 2, 2.5, h - wall / 2, w, HIGH - 2.5, wall, "#4b5866", SURFACE.wall);
  for (let x = 0; x <= w + 0.1; x += w / Math.round(w / 2.2)) solid.box(x, 0.6, back + 0.02, 0.09, 1.9, 0.12, TRIM);
  solid.box(map.board.x, 0.92, back - 0.06, 3.5, 1.5, 0.08, DARK);

  for (const s of map.sofas) {
    const x = s.x + s.w / 2, z = s.y + s.h / 2;
    solid.box(x, 0.08, z, s.w, 0.34, s.h, "#2f6a72").box(x, 0.42, z + s.h / 2 - 0.1, s.w, 0.4, 0.2, "#285a62");
    for (const k of [-1, 1]) solid.box(x + k * (s.w / 2 - 0.08), 0.3, z, 0.16, 0.3, s.h, "#285a62").box(x + k * s.w * 0.22, 0.42, z - 0.06, s.w * 0.42, 0.08, s.h - 0.24, "#3a7c84");
    solid.box(x - s.w * 0.28, 0.5, z + 0.14, 0.38, 0.32, 0.13, TONES[0]);
    clear.shadow(x, z, s.w + 0.7, s.h + 0.7);
  }
  for (const t of map.tables) {
    const x = t.x + t.w / 2, z = t.y + t.h / 2;
    solid.box(x, 0.7, z, t.w, 0.05, t.h, WOODS[2]).box(x, 0.04, z, 0.12, 0.66, 0.12, TRIM).box(x, 0, z, 0.8, 0.04, 0.5, TRIM).box(x - 0.3, 0.75, z + 0.1, 0.3, 0.012, 0.21, "#b9c2ca").box(x + 0.35, 0.75, z - 0.15, 0.24, 0.02, 0.17, "#2f6a72");
    for (const [a, b] of [[-0.45, -1], [0.45, -1], [-0.45, 1], [0.45, 1]]) { const sx = x + a, sz = z + b * (t.h / 2 + 0.16); solid.rings(sx, 0, sz, [[0, 0.17, 0.17], [0.03, 0.16, 0.16], [0.03, 0.025, 0.025], [0.42, 0.025, 0.025], [0.42, 0.18, 0.18], [0.48, 0.19, 0.19], [0.49, 0.0001, 0.0001]], ["#2f6a72", "#b5683a", "#4f6f9c", "#6d7b58"][(a > 0) * 2 + (b > 0)], 14); }
    clear.shadow(x, z, t.w + 1.3, t.h + 1.5);
  }
  const c = map.counter, cx = c.x + c.w / 2, cz = c.y + c.h / 2;
  solid.box(cx, 0, cz, c.w, 0.9, c.h, "#3d4956").box(cx, 0.9, cz, c.w + 0.06, 0.05, c.h + 0.06, WOODS[2]);
  for (let i = 0; i < 9; i++) solid.box(c.x + 0.1 + i * (c.w - 0.2) / 8, 0.05, c.y - 0.01, 0.05, 0.82, 0.03, WOODS[i % 5]);
  solid.box(cx - 0.45, 0.95, cz, 0.36, 0.42, 0.34, DARK).box(cx - 0.45, 1.28, cz - 0.19, 0.2, 0.05, 0.03, "#2fbf71", SURFACE.glow);
  for (let i = 0; i < 4; i++) cup(solid, cx + 0.05 + i * 0.16, 0.95, cz + (i % 2) * 0.1, TONES[i]);
  clear.shadow(cx, cz, c.w + 0.7, c.h + 0.7);
  for (const [i, p] of map.plants.entries()) { plant(solid, p.x, 0, p.y, 1, i); clear.shadow(p.x, p.y, 1, 1); }
  return { solid, clear };
}

const cup = (s, x, y, z, hex) => s.rings(x, y, z, [[0, 0.033, 0.033], [0.09, 0.04, 0.04], [0.09, 0.033, 0.033], [0.07, 0.0001, 0.0001]], hex, 10);
function plant(s, x, y, z, size, n) {
  s.rings(x, y, z, [[0, 0.14, 0.14], [0.34, 0.19, 0.19], [0.34, 0.16, 0.16], [0.31, 0.0001, 0.0001]].map((r) => r.map((v) => v * size)), "#3a444f", 12);
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4 + n, lean = (0.14 + (i % 3) * 0.1) * size, top = y + (0.72 + (i % 4) * 0.16) * size, tip = [x + Math.cos(t) * lean, top, z + Math.sin(t) * lean];
    s.limb([x, y + 0.3 * size, z], tip, 0.012 * size, 0.008 * size, "#3f6b42", 5).ball(tip[0], tip[1], tip[2], 0.1 * size, 0.15 * size, 0.07 * size, ["#4c9a5b", "#3d8450", "#66ad62"][i % 3]);
  }
}

/* ---------- desks ---------- */

/** A desk with its back panel, two screens and a few things of its own. */
export function desk(solid, clear, spot, tone, n) {
  const { x, y: z } = spot, top = 0.72;
  const cloth = mix("#56697a", TONES[tone], 0.16);
  solid.box(x, 0, z, 2.1, 1.36, 0.06, cloth).box(x, 1.36, z, 2.1, 0.03, 0.08, TRIM);
  // The sides of the cubicle: two cloth panels each, in a dark frame.
  for (const k of [-1, 1]) {
    const sx = x + k * 1.05;
    solid.box(sx, 0.06, z + 0.45, 0.045, 1.3, 0.9, cloth).box(sx, 1.36, z + 0.45, 0.07, 0.03, 0.96, TRIM).box(sx, 0.7, z + 0.45, 0.055, 0.025, 0.9, TRIM).box(sx, 0, z + 0.91, 0.07, 1.39, 0.04, TRIM).box(sx, 0, z + 0.45, 0.06, 0.06, 0.9, TRIM);
  }
  // Pinned notes and a card, a different lot at every desk.
  for (let i = 0; i < 3; i++) solid.box(x + 1.02, 0.98 + (i * 5 + n) % 3 * 0.1, z + 0.28 + i * 0.2, 0.006, 0.1, 0.1, ["#d9b75a", "#7fa7b8", "#c98660", "#8fae7c"][(i + n) % 4]);
  solid.box(x, top, z + 0.43, 1.8, 0.045, 0.78, "#a9794c").box(x, top - 0.02, z + 0.43, 1.78, 0.02, 0.76, "#80593a");
  for (const k of [-1, 1]) solid.box(x + k * 0.84, 0, z + 0.43, 0.05, top, 0.62, TRIM);
  solid.box(x - 0.6, 0.12, z + 0.42, 0.4, 0.56, 0.55, "#7d8995"); for (const d of [0.27, 0.45]) solid.box(x - 0.6, d, z + 0.7, 0.16, 0.015, 0.02, TRIM);
  for (const s of SCREENS) {
    const cx = x + s.x, cz = z + s.z;
    solid.box(cx, top + 0.045, cz - 0.04, 0.26, 0.015, 0.17, DARK).box(cx, top + 0.05, cz - 0.05, 0.05, 0.2, 0.03, DARK);
    frame(solid, cx, s.y, cz - 0.022, s.w + 0.035, s.h + 0.035, s.turn);
  }
  solid.box(x - 0.02, top + 0.045, z + 0.62, 0.44, 0.018, 0.14, "#2c3744").box(x - 0.02, top + 0.06, z + 0.62, 0.41, 0.008, 0.115, "#4a586a");
  solid.ball(x + 0.32, top + 0.055, z + 0.63, 0.03, 0.02, 0.05, "#2c3744");
  const side = x - 0.76, hex = TONES[(n + tone + 1) % 5];
  if (n % 4 === 0) plant(solid, side, top + 0.045, z + 0.62, 0.3, n);
  if (n % 4 === 1) for (let i = 0; i < 3; i++) solid.box(side + 0.02, top + 0.045 + i * 0.035, z + 0.6, 0.2 - i * 0.02, 0.033, 0.15, TONES[(n + i) % 5]);
  if (n % 4 === 2) { solid.rings(side, top + 0.045, z + 0.62, [[0, 0.06, 0.06], [0.02, 0.06, 0.06], [0.02, 0.012, 0.012], [0.25, 0.012, 0.012]], DARK, 10); solid.rings(side, top + 0.25, z + 0.62, [[0, 0.09, 0.09], [0.11, 0.045, 0.045]], hex, 12); }
  if (n % 4 === 3) { solid.ball(side, top + 0.09, z + 0.62, 0.05, 0.05, 0.05, "#ffd34d").ball(side, top + 0.155, z + 0.625, 0.034, 0.034, 0.034, "#ffd34d").box(side, top + 0.145, z + 0.665, 0.026, 0.012, 0.025, "#e8762c"); }
  cup(solid, x + 0.78, top + 0.045, z + 0.55, hex);
  solid.box(x, 1.44, z, 1.5, 0.37, 0.05, DARK);
  for (const k of [-0.5, 0.5]) solid.box(x + k, 1.38, z, 0.03, 0.08, 0.03, TRIM);
  clear.shadow(x, z + 0.5, 2.5, 1.7).shadow(x, z + 1.2, 1, 1);
}
/** Where a desk's screens hang, measured from the desk. The steps are on the right, past the person's shoulder. */
export const SCREENS = [{ x: 0.43, y: 1.08, z: 0.27, w: 0.84, h: 0.47, turn: -0.12 }, { x: -0.44, y: 1.08, z: 0.27, w: 0.84, h: 0.47, turn: 0.12 }];
function frame(s, x, y, z, w, h, turn) {
  const c = Math.cos(turn), q = Math.sin(turn), at = (a, b, d) => [x + a * c + d * q, y + b, z - a * q + d * c], a = w / 2, b = h / 2, k = [0.1, 0.13, 0.17];
  for (const d of [-0.02, 0.018]) s.quad(at(-a, -b, d), at(a, -b, d), at(a, b, d), at(-a, b, d), [0, 0, d > 0 ? 1 : -1], k);
  for (const e of [-a, a]) s.quad(at(e, -b, -0.02), at(e, -b, 0.018), at(e, b, 0.018), at(e, b, -0.02), [Math.sign(e), 0, 0], k);
  for (const e of [-b, b]) s.quad(at(-a, e, -0.02), at(a, e, -0.02), at(a, e, 0.018), at(-a, e, 0.018), [0, Math.sign(e), 0], k);
}

export function chair() {
  const s = new Shape(), cloth = "#33475e", plastic = "#1f2831";
  for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2, x = Math.sin(t) * 0.28, z = Math.cos(t) * 0.28; s.limb([0, 0.1, 0], [x, 0.065, z], 0.025, 0.018, plastic, 6).ball(x, 0.032, z, 0.03, 0.032, 0.03, "#11161b"); }
  s.limb([0, 0.1, 0], [0, 0.4, 0], 0.028, 0.028, "#7b8794", 8);
  s.rings(0, 0.4, 0, [[0, 0.2, 0.19], [0.02, 0.25, 0.24], [0.06, 0.25, 0.24], [0.085, 0.21, 0.2], [0.09, 0.0001, 0.0001]], cloth, 18);
  s.limb([0, 0.42, 0.2], [0, 0.7, 0.28], 0.025, 0.02, plastic, 6);
  for (let i = 0; i < 6; i++) { const y = 0.6 + i * 0.08, w = [0.17, 0.2, 0.21, 0.21, 0.195, 0.16][i]; s.limb([-w, y, 0.25 + i * 0.008], [w, y, 0.25 + i * 0.008], 0.045, 0.045, cloth, 8); }
  for (const k of [-1, 1]) s.limb([k * 0.25, 0.44, 0.08], [k * 0.29, 0.64, 0.06], 0.014, 0.014, plastic, 6).limb([k * 0.29, 0.645, 0.14], [k * 0.29, 0.645, -0.08], 0.022, 0.022, plastic, 6);
  return s;
}

/* ---------- people ---------- */

const SKIN = ["#f0c8a4", "#8a5a3c", "#d9a273", "#5f3d2b", "#e8b48c", "#b87d55"], HAIR = ["#2a1d17", "#6b4226", "#c98f45", "#17171c", "#8d3b25", "#9a9ca3"];
const SHIRT = ["#3b7dd8", "#e07a3f", "#3f9d7c", "#8c5fc7", "#d9b23c", "#c9506a", "#4a5a6d", "#54b0bd"], LEGS = ["#2d3a4b", "#56483c", "#39434d"];

/** One person sitting, facing the desk. Returns shapes that move apart from each other: body, head, left and right arm. */
export function person(n, look) {
  const skin = SKIN[n % 6], hair = HAIR[(n * 5 + 1) % 6], shirt = SHIRT[(n * 3) % 8], legs = LEGS[n % 3], sleeve = n % 2 ? skin : shirt, idle = look === "idle", waiting = look === "waiting";
  const body = new Shape(), head = new Shape(), left = new Shape(), right = new Shape(), back = idle ? 0.09 : 0;
  body.rings(0, 0.47, 0.03, [[0, 0.13, 0.1], [0.05, 0.165, 0.125], [0.2, 0.15, 0.105, back * 0.3], [0.4, 0.185, 0.11, back * 0.7], [0.52, 0.17, 0.095, back], [0.58, 0.1, 0.075, back], [0.6, 0.055, 0.055, back]], shirt, 16);
  body.limb([0, 1.03, 0.03 + back], [0, 1.13, 0.02 + back], 0.048, 0.046, skin);
  for (const k of [-1, 1]) {
    const knee = [k * 0.13, 0.52, -0.38], foot = idle ? [k * 0.1, 0.1, -0.62] : [k * 0.13, 0.1, -0.36];
    body.limb([k * 0.085, 0.53, 0], knee, 0.082, 0.062, legs).limb(knee, foot, 0.06, 0.045, legs);
    body.ball(foot[0], 0.055, foot[2] - 0.05, 0.05, 0.055, 0.11, n % 2 ? "#f1f1f1" : "#3a2d26");
  }
  // Head, with the hair as shells around it. The face looks at -z.
  const y = 1.25, z = 0.01 + back;
  head.ball(0, y, z, 0.098, 0.128, 0.112, skin).ball(0, y - 0.015, z - 0.113, 0.014, 0.02, 0.016, skin);
  for (const k of [-1, 1]) head.ball(k * 0.098, y - 0.01, z + 0.005, 0.016, 0.028, 0.02, skin).ball(k * 0.037, y + 0.012, z - 0.101, 0.011, 0.015, 0.009, "#1b1b1f").box(k * 0.037, y + 0.04, z - 0.106, 0.036, 0.008, 0.012, hair);
  head.box(0, y - 0.064, z - 0.1, 0.04, 0.007, 0.012, mix(skin, "#7a2f2f", 0.55));
  const style = n % 6;
  head.ball(0, y + 0.03, z + 0.022, 0.108, 0.122, 0.115, hair, 0.36, 1);
  if (style === 1) head.ball(0, y - 0.05, z + 0.055, 0.112, 0.19, 0.08, hair);
  if (style === 2) head.ball(0, y + 0.15, z + 0.06, 0.055, 0.052, 0.055, hair);
  if (style === 3) for (let i = 0; i < 12; i++) { const t = i * 2.4; head.ball(Math.cos(t) * 0.075, y + 0.1 + (i % 3) * 0.022, z + 0.03 + Math.sin(t) * 0.075, 0.05, 0.05, 0.05, hair); }
  if (style === 4) head.ball(0, y + 0.045, z + 0.008, 0.115, 0.115, 0.122, SHIRT[(n + 4) % 8], 0.5, 1).box(0, y + 0.05, z - 0.14, 0.15, 0.014, 0.1, SHIRT[(n + 4) % 8]);
  if (style === 5) head.ball(0, y - 0.075, z - 0.045, 0.078, 0.062, 0.07, hair);
  if (n % 3 === 0) { // headphones
    for (const k of [-1, 1]) head.ball(k * 0.112, y, z + 0.01, 0.026, 0.045, 0.042, "#232b34");
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI, b = (i + 1) / 8 * Math.PI, p = (t) => [Math.cos(t) * 0.116, y + 0.02 + Math.sin(t) * 0.145, z + 0.015]; head.limb(p(a), p(b), 0.011, 0.011, "#232b34", 6); }
  }
  if (n % 4 === 1) for (const k of [-1, 1]) { const g = [k * 0.037, y + 0.012, z - 0.112]; for (let i = 0; i < 8; i++) { const p = (t) => [g[0] + Math.cos(t) * 0.026, g[1] + Math.sin(t) * 0.022, g[2]]; head.limb(p(i / 8 * 6.283), p((i + 1) / 8 * 6.283), 0.004, 0.004, "#1f2630", 4); } }

  const arm = (s, k, elbow, hand) => { const shoulder = [k * 0.178, 0.97, 0.03 + back]; s.limb(shoulder, elbow, 0.056, 0.045, shirt).limb(elbow, hand, 0.042, 0.032, sleeve).ball(hand[0], hand[1], hand[2], 0.037, 0.03, 0.046, skin); };
  if (waiting) { arm(left, -1, [-0.24, 0.72, -0.06], [-0.14, 0.64, -0.28]); arm(right, 1, [0.27, 1.2, 0], [0.24, 1.49, -0.02]); }
  else if (idle) { arm(left, -1, [-0.27, 0.72, 0.03], [-0.27, 0.7, -0.16]); arm(right, 1, [0.25, 0.76, -0.1], [0.1, 0.93, -0.24]); cup(right, 0.07, 0.9, -0.28, "#f4f4f4"); }
  // Watching the screen, chin on one hand.
  else if (look === "background") { arm(left, -1, [-0.27, 0.72, -0.05], [-0.16, 0.8, -0.36]); arm(right, 1, [0.2, 0.84, -0.33], [0.06, 1.1, -0.15]); }
  // Hands resting on the desk, work done.
  else if (look === "finished") { arm(left, -1, [-0.26, 0.75, -0.1], [-0.05, 0.8, -0.37]); arm(right, 1, [0.26, 0.75, -0.1], [0.05, 0.83, -0.38]); }
  else { arm(left, -1, [-0.25, 0.76, -0.13], [-0.12, 0.81, -0.42]); arm(right, 1, [0.25, 0.76, -0.13], [0.11, 0.81, -0.42]); }
  return { body, head, left, right };
}

/* ---------- words and pictures ---------- */

function sheet(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; }
const font = (g, size, weight = 600) => { g.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`; };
function cut(g, text, wide) { if (g.measureText(text).width <= wide) return text; let t = text; while (t && g.measureText(`${t}…`).width > wide) t = t.slice(0, -1); return `${t.trimEnd()}…`; }
function wrap(g, text, wide, most) {
  const lines = [""];
  for (const word of text.split(" ")) { const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word; if (g.measureText(next).width <= wide || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(word); }
  if (lines.length > most) { lines.length = most; lines[most - 1] = cut(g, `${lines[most - 1]} …`, wide); }
  return lines.map((l) => cut(g, l, wide));
}

export const deskSign = (d) => sheet(768, 176, (g, w, h) => {
  g.fillStyle = "#1b232c"; g.fillRect(0, 0, w, h);
  g.fillStyle = LAMPS[d.look]; g.fillRect(0, 0, 18, h);
  g.fillStyle = "#ffffff"; font(g, 76, 700); g.fillText(cut(g, d.name, w - 80), 50, 82);
  g.fillStyle = LAMPS[d.look]; font(g, 44); g.fillText(cut(g, d.label, w - 80), 50, 145);
});
export const doorSign = (r, tone) => sheet(1100, 180, (g, w, h) => {
  g.fillStyle = TRIM; g.fillRect(0, 0, w, h);
  g.fillStyle = TONES[tone]; g.fillRect(0, 20, 20, h - 40);
  g.fillStyle = "#fff"; font(g, 96, 700); const name = cut(g, r.name, 640); g.fillText(name, 52, 124);
  const far = 52 + g.measureText(name).width + 32; g.fillStyle = "#c4d0dc"; font(g, 44, 500); g.fillText(cut(g, r.sign, w - far - 20), far, 122);
});
export const wallName = (r, tone) => sheet(1024, 180, (g, w) => {
  g.fillStyle = TONES[tone]; g.fillStyle = mix(TONES[tone], "#ffffff", 0.78); g.shadowColor = "#0008"; g.shadowBlur = 12; font(g, 130, 700); g.textAlign = "center"; g.fillText(cut(g, r.name, w - 40), w / 2, 130);
});
/** The right-hand screen: the agent's own step list. */
export const stepScreen = (d) => sheet(800, 448, (g, w, h) => {
  const off = d.look === "closed" || d.look === "quiet";
  g.fillStyle = off ? "#151b21" : "#212b35"; g.fillRect(0, 0, w, h);
  if (off) { g.fillStyle = "#77838f"; font(g, 40); g.textAlign = "center"; g.fillText(d.label, w / 2, h / 2 + 14); return; }
  g.fillStyle = { waiting: "#8a5a00", working: "#1c7a48", background: "#176d7a", finished: "#5f6f2e" }[d.look] ?? "#41698f"; g.fillRect(0, 0, w, 70);
  g.fillStyle = "#fff"; font(g, 38, 700); g.fillText(cut(g, d.label, w - 200), 28, 48);
  const done = d.steps.filter((s) => s.state === "done").length;
  if (d.steps.length) { font(g, 32); g.textAlign = "right"; g.fillText(`${done} of ${d.steps.length}`, w - 28, 47); g.textAlign = "left"; }
  if (!d.steps.length) { g.fillStyle = "#e4eaf0"; font(g, 50); wrap(g, d.line, w - 70, 4).forEach((l, i) => g.fillText(l, 34, 150 + i * 64)); return; }
  const now = d.steps.findIndex((s) => s.state === "now"), from = Math.max(0, Math.min((now < 0 ? d.steps.length : now) - 2, d.steps.length - 6));
  d.steps.slice(from, from + 6).forEach((s, i) => {
    const y = 84 + i * 60;
    if (s.state === "now") { g.fillStyle = "#2b5140"; g.fillRect(10, y - 2, w - 20, 56); }
    g.strokeStyle = s.state === "next" ? "#8795a3" : "#4cc586"; g.lineWidth = 5;
    if (s.state === "done") { g.beginPath(); g.moveTo(28, y + 27); g.lineTo(39, y + 39); g.lineTo(60, y + 13); g.stroke(); }
    else { g.beginPath(); g.arc(44, y + 26, 14, 0, 7); g.stroke(); if (s.state === "now") { g.fillStyle = "#4cc586"; g.beginPath(); g.arc(44, y + 26, 7, 0, 7); g.fill(); } }
    g.fillStyle = s.state === "now" ? "#ffffff" : "#b4c0cb"; font(g, 34, s.state === "now" ? 700 : 500); g.fillText(cut(g, s.text, w - 110), 82, y + 38);
  });
});
/** The left-hand screen: the job, and what it is doing this minute. */
export const jobScreen = (d, tone) => sheet(800, 448, (g, w, h) => {
  const off = d.look === "closed" || d.look === "quiet";
  g.fillStyle = off ? "#151b21" : "#1a222b"; g.fillRect(0, 0, w, h);
  if (off) return;
  g.fillStyle = TONES[tone]; g.fillRect(0, h - 16, w, 16);
  g.fillStyle = "#fff"; font(g, 76, 700); g.fillText(cut(g, d.name, w - 80), 40, 110);
  g.fillStyle = "#b9c6d3"; font(g, 42, 500); wrap(g, d.job, w - 80, 2).forEach((l, i) => g.fillText(l, 40, 176 + i * 50));
  if (d.doing) { g.fillStyle = "#7fe0a8"; font(g, 34); g.fillText("Right now", 40, 322); g.fillStyle = "#fff"; font(g, 46, 600); g.fillText(cut(g, d.doing, w - 80), 40, 384); }
});
export const wallScreen = (notes) => sheet(1280, 540, (g, w, h) => {
  g.fillStyle = "#14202c"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#fff"; font(g, 62, 700); g.fillText("Finished lately", 48, 88);
  notes.slice(0, 4).forEach((n, i) => { const y = 160 + i * 98; g.fillStyle = TONES[n.tone] ?? "#889"; g.fillRect(48, y - 30, 12, 72); g.fillStyle = "#fff"; font(g, 42); g.fillText(cut(g, n.title, w - 140), 84, y); g.fillStyle = "#9fb0c0"; font(g, 30, 500); g.fillText(n.by, 84, y + 40); });
});
/** What floats over a desk: a question mark, or a tick for finished work. */
export const bubble = (tick) => sheet(128, 160, (g) => {
  g.fillStyle = tick ? "#a9bf66" : "#ffb020"; g.beginPath(); g.arc(64, 62, 56, 0, 7); g.fill(); g.beginPath(); g.moveTo(40, 106); g.lineTo(88, 106); g.lineTo(64, 156); g.fill();
  if (tick) { g.strokeStyle = "#23290f"; g.lineWidth = 15; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(38, 64); g.lineTo(57, 84); g.lineTo(92, 42); g.stroke(); return; }
  g.fillStyle = "#2b1c00"; font(g, 88, 800); g.textAlign = "center"; g.fillText("?", 64, 94);
});
/* ---------- the view ---------- */

export const VIEW = 1.95; // how tall the windows are, in metres

/** One tower standing on the bottom edge, with some of its windows lit. Everything in the view is in metres. */
function tower(g, r, x, wide, high, hex, { lit = 0.5, step = 0, tip = 0, far = 0 } = {}) {
  const top = VIEW - high, shade = g.createLinearGradient(x, 0, x + wide, 0);
  shade.addColorStop(0, mix(hex, "#8d7fa6", 0.22)); shade.addColorStop(0.55, hex); shade.addColorStop(1, mix(hex, "#0c1220", 0.35)); g.fillStyle = shade;
  g.fillRect(x, top, wide, high);
  if (step) g.fillRect(x + wide * 0.18, top - step, wide * 0.64, step);
  if (tip) { g.fillRect(x + wide / 2 - 0.005, top - step - tip, 0.01, tip); g.fillStyle = "#ff6a5c"; g.beginPath(); g.arc(x + wide / 2, top - step - tip, 0.012, 0, 7); g.fill(); }
  const cols = Math.max(2, Math.round(wide / 0.034)), cw = (wide - 0.02) / cols;
  for (let y = top + 0.025; y < VIEW; y += 0.042) {
    const floor = lit * (r() < 0.18 ? 1.7 : r() < 0.2 ? 0.2 : 1); // whole floors are often lit, or dark, together
    for (let n = 0; n < cols; n++) { const on = r() < floor, k = r(); g.fillStyle = on ? mix(k < 0.6 ? "#f0c070" : k < 0.85 ? "#ffe2ae" : "#c9d8e6", hex, far) : mix(hex, "#5c6f96", 0.22); g.fillRect(x + 0.01 + n * cw + cw * 0.15, y, cw * 0.7, 0.024); }
  }
}

/** The Space Needle: three legs drawn in at the waist, the saucer, and the spire. */
function needle(g, x, high) {
  const y = (k) => VIEW - high * k, pale = "#d3d9e6", glow = g.createRadialGradient(x, y(0.83), 0, x, y(0.83), 0.5);
  glow.addColorStop(0, "#ffe6b050"); glow.addColorStop(1, "#ffe6b000"); g.fillStyle = glow; g.fillRect(x - 0.5, y(0.83) - 0.5, 1, 1);
  const leg = (k, hex, fat) => {
    g.fillStyle = hex; g.beginPath(); g.moveTo(x + k * 0.17 - fat, VIEW); g.quadraticCurveTo(x + k * 0.05 - fat, y(0.4), x + k * 0.032 - fat * 0.7, y(0.58)); g.quadraticCurveTo(x + k * 0.04 - fat * 0.6, y(0.7), x + k * 0.075 - fat * 0.6, y(0.79));
    g.lineTo(x + k * 0.075 + fat * 0.6, y(0.79)); g.quadraticCurveTo(x + k * 0.04 + fat * 0.6, y(0.7), x + k * 0.032 + fat * 0.7, y(0.58)); g.quadraticCurveTo(x + k * 0.05 + fat, y(0.4), x + k * 0.17 + fat, VIEW); g.fill();
  };
  g.fillStyle = "#6f7890"; g.fillRect(x - 0.016, y(0.8), 0.032, high * 0.8);
  leg(-1, pale, 0.018); leg(1, mix(pale, "#4a5675", 0.35), 0.018);
  for (const k of [0.2, 0.36, 0.5, 0.62]) { const half = k < 0.5 ? 0.15 - k * 0.22 : 0.035; g.fillStyle = "#a9b2c6"; g.fillRect(x - half, y(k), half * 2, 0.012); }
  const disc = (k, half, thick, hex) => { g.fillStyle = hex; g.beginPath(); g.ellipse(x, y(k), half, thick, 0, 0, 7); g.fill(); };
  disc(0.79, 0.1, 0.022, "#8c96ae"); disc(0.812, 0.165, 0.026, "#77819b"); disc(0.828, 0.215, 0.022, pale);
  g.fillStyle = "#ffd88c"; g.fillRect(x - 0.15, y(0.858), 0.3, 0.032);
  g.fillStyle = "#5b6580"; for (let n = -7; n <= 7; n++) g.fillRect(x + n * 0.02 - 0.0015, y(0.858), 0.003, 0.032);
  disc(0.862, 0.175, 0.014, pale);
  g.fillStyle = "#6fcf97"; g.beginPath(); g.moveTo(x - 0.15, y(0.866)); g.quadraticCurveTo(x - 0.05, y(0.885), x - 0.03, y(0.91)); g.lineTo(x + 0.03, y(0.91)); g.quadraticCurveTo(x + 0.05, y(0.885), x + 0.15, y(0.866)); g.fill();
  g.fillStyle = pale; g.beginPath(); g.moveTo(x - 0.014, y(0.91)); g.lineTo(x, y(1)); g.lineTo(x + 0.014, y(0.91)); g.fill();
  g.fillStyle = "#ff6a5c"; g.beginPath(); g.arc(x, y(1), 0.013, 0, 7); g.fill();
}

/** Mount Rainier, its snow still catching the last light. */
function rainier(g, x, base, high) {
  const r = chance(77), half = high * 3.1, ridge = [[-1, 0], [-0.84, 0.08], [-0.68, 0.22], [-0.56, 0.27], [-0.44, 0.46], [-0.33, 0.58], [-0.24, 0.78], [-0.17, 0.85], [-0.1, 0.96], [-0.04, 0.97], [0.02, 1], [0.09, 0.97], [0.13, 0.9], [0.2, 0.84], [0.28, 0.66], [0.34, 0.58], [0.39, 0.62], [0.45, 0.47], [0.6, 0.27], [0.72, 0.21], [0.85, 0.08], [1, 0]];
  const snow = g.createLinearGradient(0, base - high, 0, base); snow.addColorStop(0, "#e6d9e6"); snow.addColorStop(0.45, "#a79dbd"); snow.addColorStop(1, "#6b6a92");
  g.save(); g.beginPath(); ridge.forEach(([a, b], n) => g[n ? "lineTo" : "moveTo"](x + a * half, base - b * high)); g.closePath(); g.clip();
  g.fillStyle = snow; g.fillRect(x - half, base - high, half * 2, high);
  for (let n = 0; n < 46; n++) { // rock and shadow running down from the top
    const a = (n / 45 - 0.5) * 1.9, from = 0.1 + r() * 0.45, long = 0.25 + r() * 0.35, sx = x + a * half * from, sy = base - high * (1 - from * 0.9);
    g.fillStyle = a > 0.05 ? "#5d5c8a70" : "#7a739c48"; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + a * half * long + 0.03, sy + high * long); g.lineTo(sx + a * half * long - 0.03, sy + high * long * 1.05); g.fill();
  }
  g.restore();
}

/** The Great Wheel on the waterfront. */
function wheel(g, x, y, r) {
  g.strokeStyle = "#8fc7e8"; g.lineWidth = 0.008; for (let n = 0; n < 20; n++) { const a = n * Math.PI / 10; g.globalAlpha = 0.45; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
  g.globalAlpha = 1; g.lineWidth = 0.018; g.strokeStyle = "#bfe6fa"; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  g.strokeStyle = "#8a93a8"; g.beginPath(); g.moveTo(x - r * 0.6, VIEW); g.lineTo(x, y); g.lineTo(x + r * 0.6, VIEW); g.stroke();
  g.fillStyle = "#fff0c8"; for (let n = 0; n < 20; n++) { const a = n * Math.PI / 10; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.014, 0, 7); g.fill(); }
}

/** Seattle at dusk, for a window wall this many metres wide, drawn in metres from the top left. */
function seattle(g, wide) {
  const r = chance(206), posts = Math.round(wide / 2.2), pane = (k) => (Math.floor(k * posts) + 0.5) * wide / posts; // landmarks stand mid-pane, never behind a post
  const sky = g.createLinearGradient(0, 0, 0, VIEW); for (const [k, hex] of [[0, "#22376b"], [0.3, "#3c5490"], [0.52, "#6f72a6"], [0.64, "#a9859f"], [0.72, "#c99a92"]]) sky.addColorStop(k, hex);
  g.fillStyle = sky; g.fillRect(0, 0, wide, VIEW);
  const middle = wide / 2, land = VIEW - 0.66, tall = (x) => Math.exp(-(((x - middle) / (wide * 0.25)) ** 2)); // downtown rises towards the middle
  rainier(g, pane(0.68), land + 0.04, 0.64);
  for (const [up, hex, bend] of [[0.03, "#625f8c", 0.05], [-0.05, "#4a4d76", 0.035]]) { g.fillStyle = hex; g.beginPath(); g.moveTo(0, VIEW); for (let x = 0; x <= wide + 0.1; x += 0.1) g.lineTo(x, land - up - Math.sin(x * 0.9 + up * 90) * bend - Math.sin(x * 2.3) * bend * 0.4); g.lineTo(wide, VIEW); g.fill(); }
  g.fillStyle = "#33375a"; g.fillRect(0, land + 0.1, wide, VIEW);
  for (let n = 0; n < wide * 34; n++) { g.fillStyle = ["#f2b866", "#ffdca0", "#e88a5a"][n % 3]; g.globalAlpha = 0.35 + r() * 0.55; const d = 0.006 + r() * 0.008; g.fillRect(r() * wide, land + 0.06 + r() * 0.3, d, d); } // the far side of town
  g.globalAlpha = 1;
  const at = pane(0.29), peak = pane(0.68), open = (x, w) => Math.abs(x + w / 2 - at) < 0.3 || Math.abs(x + w / 2 - peak) < 1.25; // leave sky round the Needle and the mountain
  for (let x = -0.1; x < wide;) { const w = 0.14 + r() * 0.16, t = tall(x); tower(g, r, x, w, open(x, w) ? 0.4 + r() * 0.14 : 0.48 + r() * 0.22 + t * (0.2 + r() * 0.32), ["#3a426b", "#414872", "#353d63"][Math.floor(r() * 3)], { lit: 0.42, far: 0.3 }); x += w + r() * (0.3 - t * 0.26); }
  // Towers people know: Columbia Center is the tall dark one, Smith Tower the one with the pointed roof.
  const known = (x, w, high, hex, more) => tower(g, r, x, w, high, hex, more);
  const c = pane(0.38); known(c - 0.2, 0.17, 1.16, "#1d2338", { lit: 0.5 }); known(c - 0.06, 0.2, 1.36, "#191f33", { lit: 0.55, tip: 0.1 }); known(c + 0.12, 0.13, 1.06, "#1d2338", { lit: 0.5 });
  const t = pane(0.6); known(t - 0.15, 0.3, 1.12, "#4a4f74", { lit: 0.6, step: 0.09, tip: 0.07 });
  g.fillStyle = "#8f93b4"; g.beginPath(); g.arc(t, VIEW - 1.21, 0.096, Math.PI, 0); g.fill();
  const m = pane(0.79); known(m - 0.1, 0.2, 0.74, "#8d88a0", { lit: 0.5 }); known(m - 0.065, 0.13, 0.86, "#9a94aa", { lit: 0.5 });
  g.fillStyle = "#b9b3c4"; g.beginPath(); g.moveTo(m - 0.07, VIEW - 0.86); g.lineTo(m, VIEW - 1.08); g.lineTo(m + 0.07, VIEW - 0.86); g.fill(); g.fillStyle = "#8fd0ff"; g.beginPath(); g.arc(m, VIEW - 1.085, 0.014, 0, 7); g.fill();
  known(pane(0.1) - 0.12, 0.24, 0.98, "#2c3454", { lit: 0.55, step: 0.06 }); known(pane(0.18) - 0.1, 0.2, 1.16, "#333b5e", { lit: 0.5, tip: 0.08 }); known(pane(0.95) - 0.12, 0.24, 1.02, "#2f3758", { lit: 0.55, step: 0.05, tip: 0.06 });
  for (let x = 0; x < wide;) { const w = 0.16 + r() * 0.2; tower(g, r, x, w, open(x, w) ? 0.28 + r() * 0.1 : 0.36 + r() * 0.24 + tall(x) * r() * 0.3, ["#262d49", "#2d3352", "#232a42", "#4a3d4c"][Math.floor(r() * 4)], { lit: 0.52 }); x += w + 0.01 + r() * 0.16; }
  wheel(g, pane(0.86), VIEW - 0.48, 0.25);
  needle(g, at, 1.62);
  // The near streets: low roofs, the arena with its lit roof, and dark trees.
  for (let x = -0.1; x < wide;) { const w = 0.3 + r() * 0.4; tower(g, r, x, w, 0.14 + r() * 0.14, ["#1d2339", "#242a42", "#3a2f3c"][Math.floor(r() * 3)], { lit: 0.45 }); x += w + 0.02; }
  const a = pane(0.68), roof = g.createLinearGradient(0, VIEW - 0.42, 0, VIEW - 0.16); roof.addColorStop(0, "#e0568f"); roof.addColorStop(1, "#6c2c5c"); g.fillStyle = roof; g.beginPath(); g.moveTo(a - 0.62, VIEW - 0.16); g.quadraticCurveTo(a - 0.2, VIEW - 0.25, a, VIEW - 0.42); g.quadraticCurveTo(a + 0.2, VIEW - 0.25, a + 0.62, VIEW - 0.16); g.fill();
  g.fillStyle = "#ffc98a"; g.fillRect(a - 0.56, VIEW - 0.15, 1.12, 0.03);
  for (let n = 0; n < wide * 5; n++) { const x = r() * wide, k = 0.05 + r() * 0.07; g.fillStyle = ["#141b28", "#182230", "#1a2428"][n % 3]; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(x + (r() - 0.5) * k * 1.6, VIEW - k * r() * 1.3, k * 0.7, 0, 7); g.fill(); } }
}

/** What the windows look out on, as two pictures side by side so it stays sharp up close: [left, right]. */
export const outside = (wide) => [0, 1].map((half) => sheet(4096, Math.min(1024, Math.round(8192 * VIEW / wide)), (g, w, h) => { g.scale(w * 2 / wide, h / VIEW); g.translate(-half * wide / 2, 0); seattle(g, wide); }));

/* ---------- wall art ---------- */

// Every colour here is muted on purpose: it should be the nicest thing in the room, not the brightest.
const INKS = [["#2f4358", "#3f5a75", "#56718a", "#6f8292", "#4a5560", "#b5804f"], ["#27465a", "#2f6a72", "#4b8288", "#6d7f8a", "#39495a", "#c08a4e"], ["#3b3f5c", "#55567f", "#6f7397", "#7b8391", "#454c5a", "#b66f5c"], ["#2f4a44", "#48695c", "#6b8672", "#7d8b88", "#3f4d52", "#c29a55"], ["#4a3f48", "#7a4f4a", "#a0664f", "#74808a", "#3f4a57", "#d09a5b"]];
const chance = (n) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };

/** Big angled panels with pale seams between them. */
function shards(g, w, h, inks, seed, quiet) {
  const r = chance(seed * 97 + 11), cols = Math.max(3, Math.round(w / h * 2.4)), rows = 2, p = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) p.push([(i + (i && i < cols ? r() * 0.9 - 0.45 : 0)) * w / cols, (j + (j && j < rows ? r() * 0.7 - 0.35 : 0)) * h / rows]);
  const at = (i, j) => p[j * (cols + 1) + i], piece = (...c) => { g.fillStyle = inks[Math.floor(r() * (quiet ? 2 : 5.4)) % 6]; g.beginPath(); c.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); g.stroke(); };
  g.strokeStyle = quiet ? "#8a98a5" : "#aeb8c0"; g.lineWidth = h / 70; g.lineJoin = "round";
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), k = r(); if (k < 0.4) { piece(a, b, c); piece(a, c, d); } else if (k < 0.8) { piece(a, b, d); piece(b, c, d); } else piece(a, b, c, d); }
}
/** Layers of misty hills with a low sun. */
function hills(g, w, h, inks, seed) {
  const r = chance(seed * 31 + 5), sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, mix(inks[3], "#1d2630", 0.35)); sky.addColorStop(1, mix(inks[3], inks[5], 0.3)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = mix(inks[5], "#f2dcb8", 0.25); g.beginPath(); g.arc(w * (0.25 + r() * 0.5), h * 0.36, h * 0.15, 0, 7); g.fill();
  for (let i = 0; i < 5; i++) {
    const base = h * (0.44 + i * 0.13), a = r() * 9, b = r() * 9, paint = g.createLinearGradient(0, base - h * 0.15, 0, base + h * 0.3);
    paint.addColorStop(0, mix(inks[3], inks[0], i / 4)); paint.addColorStop(1, mix(inks[3], inks[0], Math.max(0, i / 4 - 0.35))); g.fillStyle = paint;
    g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, base - Math.sin(x / h * 2.1 + a) * h * 0.09 - Math.abs(Math.sin(x / h * 3.7 + b)) * h * 0.06); g.lineTo(w, h); g.fill();
  }
}
/** Quarter circles, stripes and dots on a grid. */
function arcs(g, w, h, inks, seed) {
  const r = chance(seed * 53 + 7), rows = 3, size = h / rows, pick = () => inks[Math.floor(r() * 6)];
  for (let j = 0; j < rows; j++) for (let x = 0; x < w; x += size) {
    const y = j * size, k = Math.floor(r() * 5), back = inks[Math.floor(r() * 5)]; g.save(); g.beginPath(); g.rect(x, y, size + 1, size + 1); g.clip(); g.fillStyle = back; g.fillRect(x, y, size + 1, size + 1);
    const cx = x + (r() < 0.5 ? 0 : size), cy = y + (r() < 0.5 ? 0 : size);
    if (k < 3) for (let q = 3; q; q--) { g.fillStyle = k === 0 && q === 2 ? back : pick(); g.beginPath(); g.arc(cx, cy, size * q / 3, 0, 7); g.fill(); }
    else if (k === 3) { g.fillStyle = pick(); for (let q = 0; q < 4; q++) g.fillRect(x, y + q * size / 4, size + 1, size / 8); }
    else { g.fillStyle = pick(); g.beginPath(); g.arc(x + size / 2, y + size / 2, size * 0.34, 0, 7); g.fill(); }
    g.restore();
  }
}
const ART = [hills, arcs, shards];
/** The pictures painted on the walls: [{ sheet, shape }]. Every room gets its own set. */
export function murals(map, tones) {
  const out = [], { depth, wall, w, h } = map, tall = HIGH - 0.1;
  const add = (style, tone, seed, x, y, z, wide, high, turn, quiet) => out.push({ sheet: sheet(Math.min(2048, Math.round(wide / high * 512)), 512, (g, a, b) => style(g, a, b, INKS[tone], seed, quiet)), shape: new Shape().picture(x, y, z, wide, high, turn) });
  map.rooms.forEach((r, i) => {
    add(shards, tones[i], i + 1, r.mid, 0.1 + tall / 2, wall + 0.012, r.w, tall, 0, true);
    const long = depth - wall - 1.2, z = wall + 0.5 + long / 2;
    add(ART[i % 3], tones[i], i + 4, r.x + 0.012, 1.68, z, long, 2, Math.PI / 2);
    add(ART[(i + 1) % 3], tones[i], i + 8, r.x + r.w - 0.012, 1.68, z, long, 2, -Math.PI / 2);
  });
  const deep = h - depth - wall, z = depth + deep / 2;
  add(arcs, 1, 21, wall + 0.012, 0.1 + tall / 2, z, deep, tall, Math.PI / 2);
  add(hills, 3, 22, w - wall - 0.012, 0.1 + tall / 2, z, deep, tall, -Math.PI / 2);
  return out;
}

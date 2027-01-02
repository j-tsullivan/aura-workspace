// Everything the office is made of: building, furniture, people, and the words on signs and screens. All drawn here.
import { SURFACE, Shape } from "./office-gl.js";
import { HIGH } from "./office-map.js";

export const TONES = ["#d9882b", "#2878d8", "#8a55cf", "#2c9a5a", "#d65a34"];
export const LAMPS = { working: "#2fbf71", waiting: "#ffb020", idle: "#6fa8dc", closed: "#8a94a0", quiet: "#8a94a0" };
const TRIM = "#26323f", WHITE = "#f3f5f7", DARK = "#1b232c";
const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");

/* ---------- the building ---------- */

/** Returns { solid, clear }: what you can't see through, and the glass and shadows drawn after it. */
export function building(map, tones) {
  const solid = new Shape(), clear = new Shape(), { w, h, depth, wall } = map;
  const flat = (x, y, z, sx, sz, hex, s) => solid.box(x + sx / 2, y, z + sz / 2, sx, 0.01, sz, hex, s);
  const upright = (r, y, high, hex, s = 0) => solid.box(r.x + r.w / 2, y, r.y + r.h / 2, r.w, high, r.h, hex, s);
  flat(0, -0.01, depth, w, h - depth, "#d5dbe2", SURFACE.tiles);
  flat(0, HIGH, 0, w, h, "#eef1f4", SURFACE.ceiling);
  const outer = [{ x: 0, y: 0, w, h: wall }, { x: 0, y: 0, w: wall, h }, { x: w - wall, y: 0, w: wall, h }, ...map.sides];
  for (const r of outer) { upright(r, 0, HIGH, WHITE, SURFACE.wall); solid.box(r.x + r.w / 2, 0, r.y + r.h / 2, r.w + 0.03, 0.1, r.h + 0.03, TRIM); }

  map.rooms.forEach((r, i) => {
    const tone = TONES[tones[i]];
    flat(r.x, -0.01, 0, r.w, depth, mix("#8496ab", tone, 0.28), SURFACE.carpet);
    // A band of the room's colour along the back wall.
    solid.box(r.mid, 2.02, wall + 0.01, r.w, 0.05, 0.03, tone);
    for (let z = 1.3; z < depth - 0.6; z += 2.4) for (const x of [r.x + r.w * 0.25, r.x + r.w * 0.75]) light(solid, x, z);
    // Above the door, and the frame around it.
    solid.box(r.mid, 2.3, depth, r.w, HIGH - 2.3, 0.14, TRIM).box(r.mid, 2.27, depth, r.w, 0.035, 0.16, tone);
    for (const s of [-1, 1]) solid.box(r.mid + s * (r.door / 2 + 0.03), 0, depth, 0.07, 2.3, 0.15, TRIM);
  });
  for (const f of map.fronts) {
    upright(f, 0, 0.85, WHITE, SURFACE.wall);
    solid.box(f.x + f.w / 2, 0.85, depth, f.w, 0.05, 0.15, TRIM).box(f.x + f.w / 2, 0, depth, f.w, 0.1, 0.15, TRIM);
    const n = Math.max(1, Math.round(f.w / 1.3));
    for (let i = 0; i <= n; i++) solid.box(f.x + f.w * i / n, 0.9, depth, 0.045, 1.4, 0.08, TRIM);
    clear.quad([f.x, 0.9, depth], [f.x + f.w, 0.9, depth], [f.x + f.w, 2.3, depth], [f.x, 2.3, depth], [0, 0, 1], [0.8, 0.9, 0.97], SURFACE.glass);
  }
  for (let x = 1.6; x < w - 0.6; x += 2.8) light(solid, x, depth + 2.6);

  // The window wall: a sill, a beam, posts, and the view goes in between as a picture.
  const back = h - wall;
  solid.box(w / 2, 0, h - wall / 2, w, 0.55, wall, WHITE, SURFACE.wall).box(w / 2, 0.55, back - 0.03, w, 0.05, 0.22, "#dfe4e9").box(w / 2, 2.5, h - wall / 2, w, HIGH - 2.5, wall, WHITE, SURFACE.wall);
  for (let x = 0; x <= w + 0.1; x += w / Math.round(w / 2.2)) solid.box(x, 0.6, back + 0.02, 0.09, 1.9, 0.12, TRIM);
  solid.box(map.board.x, 0.92, back - 0.06, 3.5, 1.5, 0.08, DARK);

  for (const s of map.sofas) {
    const x = s.x + s.w / 2, z = s.y + s.h / 2;
    solid.box(x, 0.08, z, s.w, 0.34, s.h, "#4d6178").box(x, 0.42, z + s.h / 2 - 0.1, s.w, 0.4, 0.2, "#435569");
    for (const k of [-1, 1]) solid.box(x + k * (s.w / 2 - 0.08), 0.3, z, 0.16, 0.3, s.h, "#435569").box(x + k * s.w * 0.22, 0.42, z - 0.06, s.w * 0.42, 0.08, s.h - 0.24, "#5b718a");
    solid.box(x - s.w * 0.28, 0.5, z + 0.14, 0.38, 0.32, 0.13, TONES[0]);
    clear.shadow(x, z, s.w + 0.7, s.h + 0.7);
  }
  for (const t of map.tables) {
    const x = t.x + t.w / 2, z = t.y + t.h / 2;
    solid.box(x, 0.7, z, t.w, 0.05, t.h, "#e6e9ec").box(x, 0.04, z, 0.12, 0.66, 0.12, TRIM).box(x, 0, z, 0.8, 0.04, 0.5, TRIM).box(x - 0.3, 0.75, z + 0.1, 0.3, 0.012, 0.21, "#ffffff").box(x + 0.35, 0.75, z - 0.15, 0.24, 0.02, 0.17, TONES[1]);
    for (const [a, b] of [[-0.45, -1], [0.45, -1], [-0.45, 1], [0.45, 1]]) { const sx = x + a, sz = z + b * (t.h / 2 + 0.16); solid.rings(sx, 0, sz, [[0, 0.17, 0.17], [0.03, 0.16, 0.16], [0.03, 0.025, 0.025], [0.42, 0.025, 0.025], [0.42, 0.18, 0.18], [0.48, 0.19, 0.19], [0.49, 0.0001, 0.0001]], TONES[(a > 0) * 2 + (b > 0)], 14); }
    clear.shadow(x, z, t.w + 1.3, t.h + 1.5);
  }
  // Framed pictures on the walls between rooms: plain coloured shapes, different in every room.
  map.rooms.forEach((r, i) => {
    for (const [side, x] of [[1, r.x], [-1, r.x + r.w]]) for (let k = 0; k * 3.3 + 2.4 < depth - 1; k++) {
      const z = 2.4 + k * 3.3, n = i * 2 + k + (side > 0), at = (d) => x + side * d;
      solid.box(at(0.015), 1.2, z, 0.03, 0.8, 1.1, TRIM).box(at(0.033), 1.23, z, 0.008, 0.74, 1.04, "#fbfaf6");
      solid.box(at(0.04), 1.23, z, 0.008, 0.26, 1.04, TONES[n % 5]).box(at(0.045), 1.23, z - 0.22 + (n % 3) * 0.2, 0.008, 0.44, 0.3, mix(TONES[(n + 2) % 5], "#ffffff", 0.35)).box(at(0.05), 1.7, z + 0.3 - (n % 2) * 0.55, 0.008, 0.16, 0.16, "#f0b429");
    }
  });
  const c = map.counter, cx = c.x + c.w / 2, cz = c.y + c.h / 2;
  solid.box(cx, 0, cz, c.w, 0.9, c.h, "#e8ebee").box(cx, 0.9, cz, c.w + 0.06, 0.05, c.h + 0.06, "#8a6a4d");
  solid.box(cx - 0.45, 0.95, cz, 0.36, 0.42, 0.34, DARK).box(cx - 0.45, 1.28, cz - 0.19, 0.2, 0.05, 0.03, "#2fbf71", SURFACE.glow);
  for (let i = 0; i < 4; i++) cup(solid, cx + 0.05 + i * 0.16, 0.95, cz + (i % 2) * 0.1, TONES[i]);
  clear.shadow(cx, cz, c.w + 0.7, c.h + 0.7);
  for (const [i, p] of map.plants.entries()) { plant(solid, p.x, 0, p.y, 1, i); clear.shadow(p.x, p.y, 1, 1); }
  return { solid, clear };
}

const light = (s, x, z) => s.box(x, HIGH - 0.03, z, 1.15, 0.03, 0.56, "#cfd6dd").box(x, HIGH - 0.035, z, 1.07, 0.02, 0.48, "#ffffff", SURFACE.glow);
const cup = (s, x, y, z, hex) => s.rings(x, y, z, [[0, 0.033, 0.033], [0.09, 0.04, 0.04], [0.09, 0.033, 0.033], [0.07, 0.0001, 0.0001]], hex, 10);
function plant(s, x, y, z, size, n) {
  s.rings(x, y, z, [[0, 0.14, 0.14], [0.34, 0.19, 0.19], [0.34, 0.16, 0.16], [0.31, 0.0001, 0.0001]].map((r) => r.map((v) => v * size)), "#e3ddd3", 12);
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4 + n, lean = (0.14 + (i % 3) * 0.1) * size, top = y + (0.72 + (i % 4) * 0.16) * size, tip = [x + Math.cos(t) * lean, top, z + Math.sin(t) * lean];
    s.limb([x, y + 0.3 * size, z], tip, 0.012 * size, 0.008 * size, "#3f6b42", 5).ball(tip[0], tip[1], tip[2], 0.1 * size, 0.15 * size, 0.07 * size, ["#4c9a5b", "#3d8450", "#66ad62"][i % 3]);
  }
}

/* ---------- desks ---------- */

/** A desk with its back panel, two screens and a few things of its own. */
export function desk(solid, clear, spot, tone, n) {
  const { x, y: z } = spot, top = 0.72;
  solid.box(x, 0, z, 2.1, 1.36, 0.06, mix("#5f7186", TONES[tone], 0.22)).box(x, 1.36, z, 2.1, 0.03, 0.08, TRIM);
  solid.box(x, top, z + 0.43, 1.8, 0.045, 0.78, "#d9b98f").box(x, top - 0.02, z + 0.43, 1.78, 0.02, 0.76, "#b8966b");
  for (const k of [-1, 1]) solid.box(x + k * 0.84, 0, z + 0.43, 0.05, top, 0.62, TRIM);
  solid.box(x - 0.6, 0.12, z + 0.42, 0.4, 0.56, 0.55, "#eceff2"); for (const d of [0.27, 0.45]) solid.box(x - 0.6, d, z + 0.7, 0.16, 0.015, 0.02, TRIM);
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
  g.fillStyle = TONES[tone]; font(g, 130, 700); g.textAlign = "center"; g.fillText(cut(g, r.name, w - 40), w / 2, 130);
});
/** The right-hand screen: the agent's own step list. */
export const stepScreen = (d) => sheet(800, 448, (g, w, h) => {
  const off = d.look === "closed" || d.look === "quiet";
  g.fillStyle = off ? "#1a2027" : "#f7f9fb"; g.fillRect(0, 0, w, h);
  if (off) { g.fillStyle = "#77838f"; font(g, 40); g.textAlign = "center"; g.fillText(d.label, w / 2, h / 2 + 14); return; }
  g.fillStyle = d.look === "waiting" ? "#8a5a00" : d.look === "working" ? "#1c7a48" : "#41698f"; g.fillRect(0, 0, w, 70);
  g.fillStyle = "#fff"; font(g, 38, 700); g.fillText(cut(g, d.label, w - 200), 28, 48);
  const done = d.steps.filter((s) => s.state === "done").length;
  if (d.steps.length) { font(g, 32); g.textAlign = "right"; g.fillText(`${done} of ${d.steps.length}`, w - 28, 47); g.textAlign = "left"; }
  if (!d.steps.length) { g.fillStyle = "#1d2733"; font(g, 50); wrap(g, d.line, w - 70, 4).forEach((l, i) => g.fillText(l, 34, 150 + i * 64)); return; }
  const now = d.steps.findIndex((s) => s.state === "now"), from = Math.max(0, Math.min((now < 0 ? d.steps.length : now) - 2, d.steps.length - 6));
  d.steps.slice(from, from + 6).forEach((s, i) => {
    const y = 84 + i * 60;
    if (s.state === "now") { g.fillStyle = "#d8f3e3"; g.fillRect(10, y - 2, w - 20, 56); }
    g.strokeStyle = s.state === "next" ? "#a3afbb" : "#1f9d5a"; g.lineWidth = 5;
    if (s.state === "done") { g.beginPath(); g.moveTo(28, y + 27); g.lineTo(39, y + 39); g.lineTo(60, y + 13); g.stroke(); }
    else { g.beginPath(); g.arc(44, y + 26, 14, 0, 7); g.stroke(); if (s.state === "now") { g.fillStyle = "#1f9d5a"; g.beginPath(); g.arc(44, y + 26, 7, 0, 7); g.fill(); } }
    g.fillStyle = s.state === "now" ? "#10202c" : "#5b6873"; font(g, 34, s.state === "now" ? 700 : 500); g.fillText(cut(g, s.text, w - 110), 82, y + 38);
  });
});
/** The left-hand screen: the job, and what it is doing this minute. */
export const jobScreen = (d, tone) => sheet(800, 448, (g, w, h) => {
  const off = d.look === "closed" || d.look === "quiet";
  g.fillStyle = off ? "#1a2027" : "#202b37"; g.fillRect(0, 0, w, h);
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
export const bubble = () => sheet(128, 160, (g) => {
  g.fillStyle = "#ffb020"; g.beginPath(); g.arc(64, 62, 56, 0, 7); g.fill(); g.beginPath(); g.moveTo(40, 106); g.lineTo(88, 106); g.lineTo(64, 156); g.fill();
  g.fillStyle = "#2b1c00"; font(g, 88, 800); g.textAlign = "center"; g.fillText("?", 64, 94);
});
/** Outside the windows: a hazy morning over hills and a small town. */
export const outside = () => sheet(2048, 256, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#9ecbf0"); sky.addColorStop(1, "#eef6fb"); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "#ffffffb0"; for (let i = 0; i < 16; i++) { const x = i * 137 % w, y = 30 + i * 53 % 70; for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + j * 26, y - (j % 2) * 8, 30, 13, 0, 0, 7); g.fill(); } }
  for (const [base, high, hex] of [[170, 34, "#b4cbd8"], [196, 26, "#95b7ac"]]) { g.fillStyle = hex; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, base - Math.sin(x / 170 + base) * high * 0.6 - Math.sin(x / 61) * high * 0.3); g.lineTo(w, h); g.fill(); }
  for (let i = 0; i < 62; i++) { const x = i * 33 + (i * 29 % 13), t = 30 + i * 47 % 62, k = 20 + i * 7 % 14; g.fillStyle = ["#7f97ab", "#8fa5b5", "#a2b3bf"][i % 3]; g.fillRect(x, h - t, k, t); g.fillStyle = "#e9f2f8b0"; for (let y = h - t + 7; y < h; y += 11) for (let q = x + 4; q < x + k - 4; q += 7) g.fillRect(q, y, 3, 5); }
});

// A very small 3D renderer: coloured shapes, a few surfaces made in the shader, and flat pictures for signs and screens.
export const SURFACE = { plain: 0, carpet: 1, tiles: 2, ceiling: 3, glow: 4, picture: 5, shadow: 6, glass: 7, wall: 8 };
const FLOATS = 12; // position 3, normal 3, colour 3, surface 1, picture position 2

const VERTEX = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in float s; layout(location=4) in vec2 uv;
uniform mat4 view, model; out vec3 wp, wn, col; out vec2 tc; flat out int surf; out float away;
void main(){ vec4 w = model * vec4(p,1.); wp = w.xyz; wn = mat3(model) * n; col = c; tc = uv; surf = int(s + .5); gl_Position = view * w; away = gl_Position.w; }`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 wp, wn, col; in vec2 tc; flat in int surf; in float away; uniform sampler2D pic; out vec4 o;
float hash(vec2 v){ v = fract(v * vec2(123.34, 456.21)); v += dot(v, v + 45.32); return fract(v.x * v.y); }
float line(vec2 v, float wide){ vec2 f = fwidth(v) + 1e-5, d = abs(fract(v - .5) - .5); vec2 a = 1. - smoothstep(vec2(wide), vec2(wide) + f * 1.5, d); return max(a.x, a.y) * clamp(.35 / max(f.x, f.y), 0., 1.); }
void main(){
  if (surf == 5) { o = texture(pic, tc); if (o.a < .03) discard; return; }
  if (surf == 6) { float d = length(tc * 2. - 1.); o = vec4(.05, .08, .16, .34 * pow(max(0., 1. - d), 1.4)); return; }
  if (surf == 7) { float shine = smoothstep(.46, .5, fract((wp.x + wp.y) * .28)) * smoothstep(.62, .58, fract((wp.x + wp.y) * .28)); o = vec4(col + shine * .1, .12 + shine * .07); return; }
  vec3 n = normalize(wn), k = col;
  if (surf == 4) { o = vec4(col, 1.); return; }
  float light = .70 + .22 * (n.y * .5 + .5) + .13 * max(dot(n, normalize(vec3(.45, .55, .7))), 0.) + .05 * max(dot(n, normalize(vec3(-.8, .2, .3))), 0.);
  if (surf == 1) { float fade = clamp(1. - away / 9., 0., 1.); k *= 1. + (hash(floor(wp.xz * 70.)) - .5) * .17 * fade; vec2 q = floor(wp.xz / vec2(.5, 1.)), r = fract(wp.xz / vec2(.5, 1.)); float tile = hash(q + 3.), dir = step(.5, hash(q + 9.)); k *= .8 + .36 * tile; float rib = mix(r.x * 9., r.y * 18., dir); k *= 1. + .1 * fade * (step(.5, fract(rib)) - .5); k = mix(k, vec3(.25, .42, .5), step(.86, tile) * .4); light = .97; }
  if (surf == 2) { float row = floor(wp.z / .17); vec2 v = vec2(wp.x / 1.5 + hash(vec2(row, 4.)), wp.z / .17); k *= .84 + .3 * hash(floor(v)); k *= 1. + .07 * sin(wp.z * 210. + sin(wp.x * 5. + row) * 3.) * clamp(1. - away / 6., 0., 1.); k *= 1. - .35 * line(v, .012); light = .97; }
  if (surf == 3) { float rib = abs(fract(wp.x / .34) - .5) * 2., far = clamp(1. - away / 16., 0., 1.); k *= 1. + (smoothstep(.35, .5, rib) - .5) * .5 * far; light = .9; }
  // Corners and the foot of a wall sit a little darker, the way they do in a real room.
  if (surf == 8) light *= mix(.87, 1., smoothstep(0., .8, wp.y)) * mix(.93, 1., smoothstep(3.3, 2.5, wp.y));
  k *= light;
  o = vec4(mix(vec3(.23, .27, .32), k, exp(-away * .011)), 1.);
}`;

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Collects triangles. Colours are "#rrggbb". */
export class Shape {
  constructor() { this.data = []; }
  corner(p, n, c, s, u = 0, v = 0) { this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], s, u, v); }
  quad(a, b, c, d, n, colour, s = 0) { for (const [p, u, v] of [[a, 0, 1], [b, 1, 1], [c, 1, 0], [a, 0, 1], [c, 1, 0], [d, 0, 0]]) this.corner(p, n, colour, s, u, v); return this; }
  /** A box by its middle (x, z), its foot y and its size. */
  box(x, y, z, w, h, d, hex, s = 0) {
    const k = rgb(hex), a = x - w / 2, b = x + w / 2, e = y + h, f = z - d / 2, g = z + d / 2;
    this.quad([a, y, g], [b, y, g], [b, e, g], [a, e, g], [0, 0, 1], k, s).quad([b, y, f], [a, y, f], [a, e, f], [b, e, f], [0, 0, -1], k, s);
    this.quad([b, y, g], [b, y, f], [b, e, f], [b, e, g], [1, 0, 0], k, s).quad([a, y, f], [a, y, g], [a, e, g], [a, e, f], [-1, 0, 0], k, s);
    return this.quad([a, e, g], [b, e, g], [b, e, f], [a, e, f], [0, 1, 0], k, s).quad([a, y, f], [b, y, f], [b, y, g], [a, y, g], [0, -1, 0], k, s);
  }
  /** A rounded thing: rings from bottom to top, each [height, half width, half depth, shift in z]. */
  rings(x, y, z, list, hex, parts = 14) {
    const k = rgb(hex), at = (r, i) => { const t = i / parts * Math.PI * 2; return [x + Math.cos(t) * r[1], y + r[0], z + Math.sin(t) * r[2] + (r[3] ?? 0)]; };
    for (let j = 0; j + 1 < list.length; j++) for (let i = 0; i < parts; i++) {
      const lo = list[j], hi = list[j + 1], normal = (r, i) => {
        const t = i / parts * Math.PI * 2, before = list[Math.max(0, list.indexOf(r) - 1)], after = list[Math.min(list.length - 1, list.indexOf(r) + 1)];
        const up = (before[1] - after[1]) / Math.max(0.001, after[0] - before[0]), nx = Math.cos(t) * r[2], nz = Math.sin(t) * r[1], flat = Math.hypot(nx, nz);
        const v = flat < 1e-6 ? [0, r === list[0] ? -1 : 1, 0] : [nx / flat, up, nz / flat], size = Math.hypot(...v);
        return v.map((q) => q / size);
      };
      for (const [r, q] of [[lo, i], [hi, i], [hi, i + 1], [lo, i], [hi, i + 1], [lo, i + 1]]) this.corner(at(r, q), normal(r, q), k, 0);
    }
    return this;
  }
  ball(x, y, z, rx, ry, rz, hex, from = 0, to = 1) {
    const list = [], n = 9;
    for (let i = 0; i <= n; i++) { const t = (from + (to - from) * i / n) * Math.PI; list.push([-Math.cos(t) * ry, Math.max(0.0001, Math.sin(t) * rx), Math.max(0.0001, Math.sin(t) * rz)]); }
    return this.rings(x, y, z, list, hex);
  }
  /** A limb from a to b, with a rounded end at both. */
  limb(a, b, ra, rb, hex, parts = 9) {
    const k = rgb(hex), d = b.map((v, i) => v - a[i]), long = Math.hypot(...d), w = d.map((v) => v / long);
    const side = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let u = cross(w, side); const size = Math.hypot(...u); u = u.map((v) => v / size); const v = cross(w, u), list = [];
    for (let i = 0; i <= 3; i++) { const t = i / 3 * Math.PI / 2; list.push([-Math.cos(t) * ra, Math.max(0.0001, Math.sin(t) * ra), -Math.cos(t)]); }
    for (let i = 0; i <= 3; i++) { const t = i / 3 * Math.PI / 2; list.push([long + Math.sin(t) * rb, Math.max(0.0001, Math.cos(t) * rb), Math.sin(t)]); }
    const put = ([along, r, lean], i) => { const t = i / parts * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), flat = Math.sqrt(Math.max(0, 1 - lean * lean)); const out = [0, 1, 2].map((q) => u[q] * c + v[q] * s); this.corner([0, 1, 2].map((q) => a[q] + w[q] * along + out[q] * r), [0, 1, 2].map((q) => out[q] * flat + w[q] * lean), k, 0); };
    for (let j = 0; j + 1 < list.length; j++) for (let i = 0; i < parts; i++) for (const [r, q] of [[j, i], [j + 1, i], [j + 1, i + 1], [j, i], [j + 1, i + 1], [j, i + 1]]) put(list[r], q);
    return this;
  }
  shadow(x, z, w, d, y = 0.012) { return this.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], [0, 1, 0], [0, 0, 0], SURFACE.shadow); }
  /** A flat picture that faces `turn` (0 faces the windows) around its middle. */
  picture(x, y, z, w, h, turn = 0) {
    const c = Math.cos(turn) * w / 2, s = Math.sin(turn) * w / 2;
    return this.quad([x - c, y - h / 2, z + s], [x + c, y - h / 2, z - s], [x + c, y + h / 2, z - s], [x - c, y + h / 2, z + s], [Math.sin(turn), 0, Math.cos(turn)], [1, 1, 1], SURFACE.picture);
  }
}

export const times = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
export const shift = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const turnY = (t) => { const c = Math.cos(t), s = Math.sin(t); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
export const turnX = (t) => { const c = Math.cos(t), s = Math.sin(t); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
export const turnZ = (t) => { const c = Math.cos(t), s = Math.sin(t); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
const STILL = shift(0, 0, 0);

/** Returns null where the browser can't do 3D. */
export function painter(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
  if (!gl) return null;
  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, make(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(program); gl.useProgram(program);
  const view = gl.getUniformLocation(program, "view"), model = gl.getUniformLocation(program, "model"), fine = gl.getExtension("EXT_texture_filter_anisotropic");
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  return {
    lost: () => gl.isContextLost(),
    mesh(shape) {
      const array = gl.createVertexArray(), buffer = gl.createBuffer(), data = new Float32Array(shape.data);
      gl.bindVertexArray(array); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      [3, 3, 3, 1, 2].reduce((at, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, FLOATS * 4, at * 4); return at + n; }, 0);
      return { array, count: data.length / FLOATS, free() { gl.deleteBuffer(buffer); gl.deleteVertexArray(array); } };
    },
    picture(source, old) {
      const t = old ?? gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(fine.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    },
    forget(t) { gl.deleteTexture(t); },
    start(w, h, eye, yaw, pitch, lens) {
      gl.viewport(0, 0, w, h); gl.clearColor(0.23, 0.27, 0.32, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const f = 1 / Math.tan(lens / 2), near = 0.08, far = 90, p = new Float32Array([f * h / w, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
      gl.uniformMatrix4fv(view, false, times(p, times(turnX(-pitch), times(turnY(yaw), shift(-eye[0], -eye[1], -eye[2])))));
    },
    draw(mesh, at = STILL, picture = null) {
      if (picture) gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.uniformMatrix4fv(model, false, at); gl.bindVertexArray(mesh.array); gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    },
    see(through) { if (through) gl.enable(gl.BLEND); else gl.disable(gl.BLEND); gl.depthMask(!through); },
  };
}

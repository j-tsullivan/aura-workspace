// The agents: small made-up creatures, drawn in code. The desk's number picks the looks, so neighbours always differ.
const NS = "http://www.w3.org/2000/svg";
function s(tag, props = {}, ...kids) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}
const p = (d, cls, more) => s("path", { d, class: cls, ...more });
const c = (cx, cy, r, cls) => s("circle", { cx, cy, r, class: cls });
const r = (x, y, width, height, cls, rx = 2) => s("rect", { x, y, width, height, rx, class: cls });

// Drawn around a head whose middle is at 110,70.
const TOPS = [
  () => [p("M96 50Q84 30 70 30Q76 48 92 58Z", "skin"), p("M124 50Q136 30 150 30Q144 48 128 58Z", "skin")],                                   // leaf ears
  () => [p("M76 54Q80 22 110 20Q140 22 144 54Q110 42 76 54Z", "hat"), c(96, 38, 5, "spot"), c(118, 31, 4, "spot"), c(130, 44, 4, "spot")],   // mushroom cap
  () => [p("M92 50Q78 44 80 26Q90 28 99 45Z", "horn"), p("M128 50Q142 44 140 26Q130 28 121 45Z", "horn")],                                   // horns
  () => [p("M74 54Q110 38 146 54L138 47Q124 42 120 20Q118 8 130 12Q108 2 98 24Q94 42 82 47Z", "hat"), c(109, 33, 4, "gemstone")],          // crooked hat
  () => [p("M110 46Q108 30 112 22", "stem"), p("M112 24Q124 8 136 18Q128 30 112 24Z", "leaf"), p("M111 28Q98 14 88 22Q96 34 111 28Z", "leaf")], // sprout
  () => [p("M90 52L88 30L100 41L110 25L120 41L132 30L130 52Q110 44 90 52Z", "metal"), c(110, 42, 4, "gemstone")],                             // small crown
  () => [p("M84 62Q82 32 110 30Q138 32 136 62L130 56Q110 46 90 56Z", "metal"), p("M107 30L110 14L113 30Z", "plume")],                          // helmet
];
const PROPS = [
  () => [r(36, 104, 30, 7, "book1"), r(39, 97, 26, 7, "book2"), r(35, 90, 28, 7, "book3")],                                                   // books
  () => [p("M44 111L47 92H59L62 111Z", "glass"), p("M46 100H60L62 111H44Z", "brew"), r(48, 87, 10, 6, "wood2")],                             // potion
  () => [p("M34 111L64 101L67 106L40 113Z", "paper"), c(37, 110, 4, "paper"), p("M44 109L50 106L55 107L60 104", "ink")],                      // map
  () => [p("M50 111L46 99L53 90L61 98L58 111Z", "gemstone"), p("M41 111L39 104L44 100L47 111Z", "gemstone")],                                 // gems
];

const OVER = [1, 3, 6]; // hats that sit on top of the head; the rest grow from behind it

export function creature(n, look) {
  const kind = n % TOPS.length, top = TOPS[kind], prop = PROPS[n % PROPS.length], here = look !== "closed", over = OVER.includes(kind);
  const art = s("svg", { viewBox: "0 0 220 160", "aria-hidden": "true", class: `art tone-${n % 6}` });
  art.append(s("ellipse", { cx: 110, cy: 150, rx: 92, ry: 7, class: "shade" }));
  art.append(p("M78 142V78Q78 62 110 62Q142 62 142 78V142Z", "chair"), p("M86 130V82Q88 72 110 72Q132 72 134 82V130Z", "seat"));
  if (here) {
    if (look === "working") art.append(c(110, 76, 52, "aura"));
    const head = s("g", { class: "head" }, ...(over ? [] : top()),
      s("ellipse", { cx: 110, cy: 70, rx: 31, ry: 26, class: "skin" }),
      ...(over ? top() : []),
      ...face(look));
    art.append(s("g", { class: "body" }, p("M80 142Q78 92 110 90Q142 92 140 142Z", "robe"), p("M104 92L110 104L116 92Z", "trim"), head));
  }
  art.append(...prop(), r(24, 111, 172, 9, "top", 3), r(32, 120, 156, 27, "front"), r(40, 125, 42, 16, "drawer"), r(138, 125, 42, 16, "drawer"), c(61, 133, 2.5, "knob"), c(159, 133, 2.5, "knob"));
  // The rune slab it works on, seen from behind, and a candle that says whether anyone's in.
  art.append(p("M87 111L90 92H130L133 111Z", "slab"), p("M110 96L115 102L110 108L105 102Z", "rune"));
  art.append(r(168, 94, 9, 17, "wax"), p("M164 111H181V108H164Z", "metal"));
  if (here && look !== "quiet") art.append(s("g", { class: "flame" }, c(172.5, 86, 13, "halo"), p("M172.5 76Q180 87 172.5 93Q165 87 172.5 76Z", "fire")));
  if (look === "working") art.append(p("M82 106Q78 98 88 97Q96 98 95 106Z", "skin paw left"), p("M125 106Q124 98 132 97Q142 98 138 106Z", "skin paw right"),
    c(72, 96, 2.2, "spark one"), c(148, 92, 2.2, "spark two"), c(154, 100, 1.8, "spark three"));
  if (look === "waiting") art.append(s("g", { class: "wave" }, p("M136 104Q154 92 154 62", "arm"), c(154, 58, 8, "skin")),
    s("g", { class: "bubble" }, p("M164 14H200Q206 14 206 20V42Q206 48 200 48H182L172 58V48H164Q158 48 158 42V20Q158 14 164 14Z", "paper"), p("M175 26Q176 20 182 20Q189 20 189 26Q189 30 182 32V35", "ask"), c(182, 41, 2.4, "dot")));
  if (look === "idle") art.append(r(136, 97, 16, 14, "mug", 3), p("M152 100Q159 100 158 105Q157 109 152 108", "handle"), p("M141 93Q138 88 142 84Q145 80 142 76", "steam"), p("M148 93Q145 88 149 84Q152 80 149 76", "steam late"));
  if (look === "quiet") art.append(p("M24 111V74M24 111H62M24 111L52 82M24 82Q36 84 33 102Q46 100 50 111M24 92Q31 94 30 105Q38 104 41 111", "web"));
  return art;
}

function face(look) {
  if (look === "idle" || look === "quiet") return [p("M94 72Q99 77 104 72", "lid"), p("M116 72Q121 77 126 72", "lid"), p("M106 82Q110 84 114 82", "lid")];
  const y = look === "waiting" ? 68 : 73;
  return [s("g", { class: "eyes" }, c(99, y, 4.5, "eye"), c(121, y, 4.5, "eye"), c(100.5, y - 1.5, 1.4, "glint"), c(122.5, y - 1.5, 1.4, "glint")),
    look === "waiting" ? c(110, 82, 3, "eye") : p("M105 82Q110 87 115 82", "lid")];
}

import { activity } from "./activity.js";
// Every string from a post goes in through textContent or setAttribute. Nothing here parses HTML.

const $ = (id) => document.getElementById(id);
let data = JSON.parse($("data").textContent);
let picked = null;          // milestone the reader chose; null follows the current one
let shown = 20;             // timeline length
let misses = 0;             // failed checks in a row
let unseen = 0;             // posts that arrived while the tab was hidden
const cards = new Map();    // post id -> { json, node }, so an update never rebuilds what you're reading
const params = new URLSearchParams(location.search);
const filter = { by: params.get("by") ?? "", m: params.get("m") ?? "" };

const KIND = { update: "Update", done: "Finished", show: "To see", blocked: "Blocked" };

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return node;
}
function svg(tag, props = {}, ...kids) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

const builder = (id) => data.builders.find((b) => b.id === id);
const current = () => data.milestones.find((m) => !m.done) ?? data.milestones.at(-1);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${plural(Math.floor(s / 3600), "hour")} ago`;
  if (s < 86400 * 14) return `${plural(Math.floor(s / 86400), "day")} ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
const when = (iso) => el("time", { datetime: iso, title: new Date(iso).toLocaleString(), "data-ago": true }, ago(iso));
// Colour and shape come from a builder's place in the list, so a new builder needs no styling.
const look = (b) => `who-${data.builders.indexOf(b) % 5}`;
const mark = (b) => el("span", { class: `mark ${look(b)}`, "aria-hidden": "true" }, el("span", {}, b.name[0]));

/* ---------- path and milestone ---------- */

function drawPath() {
  const now = current(), sel = picked ?? now.number;
  const done = data.milestones.filter((m) => m.done).length;
  $("summary").replaceChildren(`${done} of ${data.milestones.length} milestones done. `, data.waiting.length
    ? el("a", { href: "#waiting", "data-key": "to-waiting" }, `${plural(data.waiting.length, "thing")} waiting on a person`) : "Nothing is waiting on a person.");
  $("orbs").replaceChildren(...data.milestones.map((m) => {
    const state = m.done ? "done" : m === now ? "current" : "ahead";
    return el("button", {
      type: "button", role: "tab", id: `tab-${m.number}`, class: `orb ${state} tier-${m.number}`,
      "aria-selected": String(m.number === sel), "aria-controls": "stone", tabindex: m.number === sel ? "0" : "-1",
      "aria-label": `Milestone ${m.number}, ${m.name}: ${{ done: "done", current: "in progress", ahead: "not started" }[state]}`,
      onclick: () => pick(m.number),
    }, el("span", { class: "gem" }, el("span", {}, String(m.number))), el("span", { class: "orb-name" }, m.name));
  }));
  drawStone(data.milestones.find((m) => m.number === sel) ?? now);
}
function pick(n, focus) {
  picked = n === current().number ? null : n;
  drawPath();
  if (focus || document.activeElement === document.body) $(`tab-${n}`).focus();
}
$("orbs").addEventListener("keydown", (e) => {
  const at = data.milestones.findIndex((m) => m.number === (picked ?? current().number)), last = data.milestones.length - 1;
  const to = { ArrowRight: Math.min(at + 1, last), ArrowDown: Math.min(at + 1, last), ArrowLeft: Math.max(at - 1, 0), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  pick(data.milestones[to].number, true);
});

function ring(m) {
  const total = m.steps.length, lit = m.steps.filter((s) => s.done).length, r = 84, c = 2 * Math.PI * r;
  const art = svg("svg", { viewBox: "0 0 200 200", role: "img", "aria-label": total ? `${lit} of ${total} steps done` : m.done ? "Done" : "No steps listed yet" });
  if (total) {
    const gap = total > 1 ? Math.min(9, c / total / 3) : 0, part = c / total;
    for (let i = 0; i < total; i++) {
      art.append(svg("circle", {
        class: i < lit ? "seg lit" : "seg", cx: 100, cy: 100, r, transform: "rotate(-90 100 100)",
        "stroke-dasharray": `${part - gap} ${c - part + gap}`, "stroke-dashoffset": -(i * part + gap / 2),
      }));
    }
  } else art.append(svg("circle", { class: m.done ? "seg lit" : "seg faint", cx: 100, cy: 100, r }));
  return el("div", { class: `ring ${lit || m.done ? "" : "cold"}` },
    el("div", { class: "aura", "aria-hidden": "true" }, el("i"), el("i"), el("i")), art,
    el("div", { class: "ring-text", "aria-hidden": "true" }, el("b", {}, total ? String(lit) : m.done ? "Done" : String(m.number)),
      el("span", {}, total ? `of ${plural(total, "step")}` : m.done ? "" : "not started")));
}

function drawStone(m) {
  const left = m.steps.filter((s) => !s.done), done = m.steps.filter((s) => s.done);
  const state = m.done ? "Done" : m === current() ? "In progress" : "Not started";
  const list = (items, cls) => el("ul", { class: `steps ${cls}` }, items.map((s) => el("li", {}, s.text)));
  $("stone").className = `stone tier-${m.number}`;
  $("stone").setAttribute("aria-labelledby", `tab-${m.number}`);
  const wasOpen = $("stone").querySelector("details")?.open && $("stone").dataset.m === String(m.number);
  $("stone").dataset.m = m.number;
  $("stone").replaceChildren(ring(m), el("div", { class: "stone-text" },
    el("p", { class: "eyebrow" }, `Milestone ${m.number}, ${state.toLowerCase()}`),
    el("h2", {}, m.name),
    el("p", {}, m.goal),
    left.length ? [el("h3", {}, "Still to do"), list(left, "todo")] : null,
    !m.steps.length && !m.done ? el("p", { class: "muted" }, "Its steps get listed when work on it starts.") : null,
    done.length ? el("details", { open: wasOpen }, el("summary", {}, `${plural(done.length, "step")} finished`), list(done, "ticked")) : null,
    el("p", { class: "exit" }, el("b", {}, "Finished when: "), m.exit)));
}

/* ---------- builders, waiting, playable ---------- */

function drawHero() {
  const shots = data.posts.flatMap(post => post.shots.map(shot => ({ post, shot })));
  const hero = $("hero");
  hero.hidden = !shots.length;
  if (!shots.length) return;
  const { post, shot } = shots[0];
  const open = i => openViewer(shots.map(item => item.shot), i);
  const frame = ({ shot }, i) => el("button", {
    class: i ? "thumb" : "cover", "data-key": "photo-" + shot.file,
    "aria-label": "Enlarge " + shot.alt, onclick: () => open(i),
  }, el("img", { src: "shots/" + encodeURIComponent(shot.file), alt: shot.alt, fetchpriority: i ? "auto" : "high" }));
  const title = el("h2");
  title.textContent = post.title;
  hero.replaceChildren(frame({ shot }, 0), el("div", { class: "caption" },
    el("p", { class: "eyebrow" }, "Latest screenshot"), title,
    el("p", {}, builder(post.by).name, "  \u00b7  ", when(post.at))),
    el("div", { class: "strip" }, shots.slice(1, 4).map((item, i) => frame(item, i + 1)),
      el("button", { class: "gallery", onclick: () => open(0), "data-key": "gallery" }, plural(shots.length, "shot"))));
}

function drawCrew() {
  $("crew").replaceChildren(...data.builders.map((b) => {
    const last = data.posts.find((p) => p.by === b.id);
    const status = activity(last?.at);
    return el("article", { class: `builder ${status} ${look(b)}` }, mark(b), el("div", {},
      el("h3", {}, b.name, status === "quiet" && el("small", {}, last ? "Gone quiet" : "Lurking")),
      b.now ? el("p", { class: "doing" }, b.now.text) : el("p", { class: "doing muted" }, "No task posted"),
      el("p", { class: "meta" },
        b.now ? el("span", {}, b.now.agent ? `${b.now.agent}, set ` : "Set ", when(b.now.at)) : null,
        last ? el("span", {}, "Last post ", when(last.at)) : el("span", {}, "No posts yet"))));
  }));
}

function drawSide() {
  $("wait").replaceChildren(data.waiting.length
    ? el("ul", { class: "waits" }, data.waiting.map((w) => el("li", {},
      el("p", {}, w.text),
      el("p", { class: "meta" },
        el("span", { class: "marks" }, w.for.map((id) => mark(builder(id))), w.for.length > 1 && w.for.length === data.builders.length ? "Everyone" : w.for.map((id) => builder(id).name).join(", ")),
        el("span", {}, "Since ", when(w.at))))))
    : el("p", { class: "empty" }, "All clear."));
  $("play").replaceChildren(...(data.playable.length
    ? data.playable.map((p) => el("div", { class: "play" }, el("h3", {}, p.where), el("p", {}, p.text), el("p", { class: "meta" }, el("span", {}, "Updated ", when(p.at)))))
    : [el("p", { class: "empty" }, "Nothing to play yet. The first playable piece arrives with the thin slice.")]));
}

/* ---------- timeline ---------- */

function drawFilters() {
  const make = (value, label, b) => el("button", { type: "button", "data-key": `by-${value}`, "aria-pressed": String(filter.by === value), onclick: () => setFilter({ by: value }) }, b && mark(b), label);
  const select = el("select", { id: "f-m", "data-key": "f-m", onchange: (e) => setFilter({ m: e.target.value }) },
    el("option", { value: "" }, "All milestones"),
    data.milestones.map((m) => {
      const n = data.posts.filter((p) => p.milestone === m.number).length;
      return el("option", { value: String(m.number) }, `${m.number}. ${m.name}${n ? ` (${n})` : ""}`);
    }));
  select.value = filter.m;
  $("filters").replaceChildren(
    el("div", { class: "pick", role: "group", "aria-label": "Show posts by" }, make("", "Everyone"), data.builders.map((b) => make(b.id, b.name, b))),
    el("label", { class: "hidden", for: "f-m" }, "Milestone"), select);
}
function setFilter(change) {
  Object.assign(filter, change);
  shown = 20;
  const q = new URLSearchParams();
  if (filter.by) q.set("by", filter.by);
  if (filter.m) q.set("m", filter.m);
  history.replaceState(null, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
  keepFocus(() => { drawFilters(); drawPosts(); });
}

function card(p) {
  const json = JSON.stringify(p), old = cards.get(p.id);
  if (old?.json === json) return old.node;
  const b = builder(p.by), m = data.milestones.find((x) => x.number === p.milestone);
  const title = el("h4", { id: `t-${p.id}` }), body = el("p", { class: "text" });
  title.textContent = p.title;
  body.textContent = p.text;
  const node = el("article", { class: `post ${p.kind} ${look(b)}`, id: `post-${p.id}`, "aria-labelledby": `t-${p.id}` },
    mark(b),
    el("div", { class: "post-body" },
      el("p", { class: "meta" }, el("b", {}, b.name), p.agent && el("span", {}, `via ${p.agent}`), when(p.at)),
      title, body,
      p.shots.length ? el("div", { class: `shots n${p.shots.length}` }, p.shots.map((s, i) => el("button", {
        type: "button", class: "shot", "aria-label": `Open screenshot: ${s.alt}`, onclick: () => openViewer(p.shots, i),
      }, el("img", { src: `shots/${encodeURIComponent(s.file)}`, width: s.width, height: s.height, alt: s.alt, loading: "lazy", decoding: "async" })))) : null,
      el("p", { class: "tags" }, el("span", { class: "kind" }, KIND[p.kind]), el("span", {}, `Milestone ${m.number}, ${m.name}`))));
  cards.set(p.id, { json, node });
  return node;
}

function drawPosts() {
  const list = data.posts.filter((p) => (!filter.by || p.by === filter.by) && (!filter.m || String(p.milestone) === filter.m));
  if (!list.length) {
    const filtered = filter.by || filter.m;
    $("posts").replaceChildren(el("div", { class: "empty" },
      el("p", {}, filtered ? "No posts match this yet." : "No posts yet. The first one lands here when an agent finishes something."),
      filtered ? el("button", { type: "button", onclick: () => setFilter({ by: "", m: "" }) }, "Show all posts") : null));
    return;
  }
  const out = [];
  let day = "";
  for (const p of list.slice(0, shown)) {
    const d = new Date(p.at).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    if (d !== day) out.push(el("h3", { class: "day" }, day = d));
    out.push(card(p));
  }
  if (list.length > shown) out.push(el("button", { type: "button", class: "older", "data-key": "older", onclick: () => { shown += 20; keepFocus(drawPosts); } }, `Show older posts (${list.length - shown} more)`));
  $("posts").replaceChildren(...out);
}

/* ---------- screenshot viewer ---------- */

let views = [], view = 0;
function openViewer(shots, i) { views = shots; showView(i); $("viewer").showModal(); }
function showView(i) {
  view = (i + views.length) % views.length;
  const s = views[view], src = `shots/${encodeURIComponent(s.file)}`, img = $("view-img");
  img.src = src; img.alt = s.alt; img.width = s.width; img.height = s.height;
  $("view-alt").textContent = s.alt;
  $("view-full").href = src;
  $("view-prev").hidden = $("view-next").hidden = views.length < 2;
}
$("view-prev").onclick = () => showView(view - 1);
$("view-next").onclick = () => showView(view + 1);
$("view-close").onclick = () => $("viewer").close();
$("viewer").addEventListener("click", (e) => { if (e.target === $("viewer") || e.target.tagName === "FIGURE") $("viewer").close(); });
$("viewer").addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") showView(view - 1);
  if (e.key === "ArrowRight") showView(view + 1);
});

/* ---------- staying current ---------- */

function keepFocus(draw) {
  const a = document.activeElement, key = a?.dataset?.key, id = a?.id;
  draw();
  if (a && a !== document.body && document.activeElement !== a) {
    const back = a.isConnected ? a : key ? document.querySelector(`[data-key="${CSS.escape(key)}"]`) : id && $(id);
    back?.focus({ preventScroll: true });
  }
}
function drawAll() {
  // Hold the post being read in place when newer ones land above it.
  const anchor = [...document.querySelectorAll(".post")].find((n) => n.getBoundingClientRect().bottom > 0);
  const reading = anchor && anchor.getBoundingClientRect().top < innerHeight / 2 && scrollY > 0;
  const before = anchor?.getBoundingClientRect().top;
  keepFocus(() => { drawHero(); drawPath(); drawSide(); drawFilters(); drawPosts(); });
  if (reading && anchor.isConnected) scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: "instant" });
  drawSync();
}
function drawSync() {
  $("sync").classList.toggle("off", misses > 2);
  $("sync").replaceChildren(...(misses > 2 ? ["Can't check for new posts. Still trying."] : ["Live"]));
}
function tick() {
  drawCrew();
  for (const t of document.querySelectorAll("[data-ago]")) t.textContent = ago(t.dateTime);
}

async function check() {
  try {
    const r = await fetch(`data.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const next = await r.json();
    misses = 0;
    if (next.app !== data.app && !$("viewer").open) {
      // The page itself changed, not just the posts. Reload once for that version.
      let seen = null;
      try { seen = sessionStorage.getItem("aura-app"); sessionStorage.setItem("aura-app", next.app); } catch { seen = next.app; }
      if (seen !== next.app) return location.reload();
    }
    // A slow cache can briefly hand back an older copy; never go backwards.
    if (next.version !== data.version && next.builtAt > data.builtAt) {
      const had = new Set(data.posts.map((p) => p.id));
      const fresh = next.posts.filter((p) => !had.has(p.id));
      data = next;
      drawAll();
      for (const p of fresh) cards.get(p.id)?.node.classList.add("fresh");
      if (fresh.length) {
        $("announce").textContent = `${plural(fresh.length, "new post")}: ${fresh[0].title}`;
        if (document.hidden) document.title = `(${unseen += fresh.length}) Lootmaxxing - Build journal`;
      }
    }
  } catch { misses++; }
  tick();
  drawSync();
}
setInterval(check, 45_000);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  unseen = 0;
  document.title = "Lootmaxxing - Build journal";
  check();
});


drawAll();
drawCrew();
check();

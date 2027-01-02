import { deskNow, newer, readReport } from "./office-data.js";
import { walkView } from "./office-walk.js";
// Every string from a report or post goes in through textContent or setAttribute. Nothing here parses HTML.

const REPO = "j-tsullivan/aura-workspace";
const LOOK = 65_000;          // GitHub lets a visitor ask 60 times an hour
const NAMES = { "j-tsullivan": "Rabbit", Miguel6680: "Miguel" };
const SHORT = { working: "Working", background: "Running in background", waiting: "Needs its person", finished: "Finished", idle: "Idle", closed: "Chat closed", quiet: "No recent news" };
const LABEL = { working: "Working", background: "Running in the background", waiting: "Waiting for its person", finished: "Finished", idle: "Idle", closed: "Chat closed", quiet: "No recent news" };

const BUSY = ["working", "background"]; // its turn may be over, but what it started is not

const $ = (id) => document.getElementById(id);
const app = document.body.dataset.app;
let data = null;              // the journal's data.json: builders and posts
const reports = new Map();    // builder id -> newest report
const shas = new Map();       // builder id -> commit that report came from
const drawn = new Map();      // desk key -> { json, node }
let view = "walk";            // or "list"
let office = [];
let misses = 0, limitedUntil = 0, lastLook = 0, lastPage = 0, first = true;

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? "" : v);
  node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return node;
}
function span(ms) {
  const m = Math.floor(Math.max(0, ms) / 60_000);
  if (m < 1) return "under a minute";
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} hr${m % 60 && m < 600 ? ` ${m % 60} min` : ""}`;
  return `${Math.floor(m / 1440)} ${m < 2880 ? "day" : "days"}`;
}
const ago = (iso) => Date.now() - Date.parse(iso) < 60_000 ? "just now" : `${span(Date.now() - Date.parse(iso))} ago`;
const clock = (iso, kind) => el("time", { datetime: iso, title: new Date(iso).toLocaleString(), "data-kind": kind }, kind === "for" ? `for ${span(Date.now() - Date.parse(iso))}` : ago(iso));
const nameOf = (b) => NAMES[b.id] ?? b.name;

/* ---------- drawing ---------- */

const STEP = { done: "Done", now: "Doing now", next: "Still to do" };
const stepList = (d) => d.steps.length > 0 && el("ol", { class: "steps", "aria-label": "Its steps" }, d.steps.map((s) => el("li", { class: s.state }, el("span", { class: "hidden" }, `${STEP[s.state]}: `), s.text)));

function says(d) {
  const quiet = d.look === "quiet";
  return [el("h3", {}, d.name), d.job && el("p", { class: "job" }, d.job),
    el("p", { class: "state" }, LABEL[d.look], !quiet && d.since && [" ", clock(d.since, "for")]),
    el("p", { class: "line" }, quiet ? `Last heard: ${d.text}` : d.text),
    (d.look === "working" || d.look === "waiting") && d.doing && el("p", { class: "doing" }, el("b", {}, "Right now: "), d.doing),
    !quiet && stepList(d),
    el("p", { class: "seen" }, quiet ? "Last report " : "Checked ", clock(d.seen, "ago"))].filter(Boolean);
}

function desk(b, d) {
  const key = `${b.id}/${d.name}`, json = JSON.stringify([d.look, d.text, d.job, d.since, d.doing, d.steps]), old = drawn.get(key);
  if (old?.json === json) {
    const t = old.node.querySelector(".seen time"); // only the "checked" time moved on
    t.replaceWith(clock(d.seen, "ago"));
    return old.node;
  }
  const node = el("article", { class: `desk ${d.look}` }, says(d));
  if (old && !first) node.classList.add("changed");
  drawn.set(key, { json, node });
  return node;
}

/** A builder with no desks yet: only what the journal already knows, said as such. */
const emptyRoom = (b) => el("div", { class: "unmanned" }, journalSays(b));
function journalSays(b) {
  const last = data.posts.find((p) => p.by === b.id);
  return el("div", {},
    el("p", {}, `${nameOf(b)}'s agents don't have desks yet, so this isn't live.`),
    b.now && el("p", { class: "journal" }, el("b", {}, "Their last note in the journal: "), b.now.text, " ", clock(b.now.at, "ago")),
    last ? el("p", { class: "journal" }, el("b", {}, "Their last journal post: "), last.title, " ", clock(last.at, "ago"))
      : !b.now && el("p", { class: "journal" }, "Nothing in the journal from them yet."));
}

function draw() {
  if (!data) return;
  const count = { working: 0, background: 0, waiting: 0, finished: 0, idle: 0, closed: 0, quiet: 0 };
  const office = data.builders.map((b) => {
    const r = reports.get(b.id), desks = r?.desks.map((d) => deskNow(d, r)) ?? [];
    for (const d of desks) count[d.look]++;
    return { b, desks, busy: desks.filter((d) => BUSY.includes(d.look)).length };
  });
  if (view === "walk") drawWalk(office); else drawList(office);
  drawGo(office);
  drawTally(count);
  drawNotes($("notes"));
  first = false;
}

function drawList(office) {
  const rooms = office.map(({ b, desks, busy }, i) => {
    return { size: desks.length, node: el("section", { class: `room who-${i % 5} ${desks.length ? "open" : "dark"}`, "aria-label": `${nameOf(b)}'s room` },
      el("div", { class: "wall" }, el("h2", {}, nameOf(b)),
        el("p", {}, desks.length ? `${busy} of ${desks.length} busy` : "Empty for now")),
      desks.length ? el("div", { class: "floor" }, desks.map((d) => desk(b, d))) : emptyRoom(b)) };
  });
  // Rooms with agents in them come first; builders keep their order otherwise.
  rooms.sort((a, b) => Boolean(b.size) - Boolean(a.size));
  $("rooms").replaceChildren(...rooms.map((r) => r.node));
}

/* ---------- walking around ---------- */

const walk = walkView($("stage"), (hit) => {
  if (hit.board) { const box = el("div", { class: "pinned" }); drawNotes(box); return [el("h3", {}, "Finished lately"), el("p", { class: "job" }, "From the build journal"), box]; }
  const room = office[hit.room], d = room?.desks[hit.desk];
  if (!room) return null;
  return d ? el("article", { class: `desk ${d.look}` }, el("p", { class: "whose" }, `${nameOf(room.b)}'s agent`), says(d)) : el("article", { class: "desk closed" }, el("h3", {}, `${nameOf(room.b)}'s room`), journalSays(room.b));
}, no3d);
function drawWalk(now) {
  office = now;
  walk?.update(now.map(({ b, desks, busy }, i) => ({
    id: b.id, name: nameOf(b), tone: i % 5, sign: desks.length ? `${busy} of ${desks.length} busy` : "Not live yet",
    desks: desks.map((d, n) => ({ name: d.name, job: d.job, look: d.look, label: SHORT[d.look], line: d.text, doing: d.look === "working" || d.look === "waiting" ? d.doing : "", steps: d.look === "quiet" ? [] : d.steps, art: i * 3 + n })),
  })), finished().map((p) => ({ title: p.title, by: nameOf(data.builders.find((b) => b.id === p.by)), tone: whose(p) })));
}
function drawGo(now) {
  const key = JSON.stringify(now.map((r) => [r.b.id, r.busy]));
  if ($("go").dataset.key === key) return; // leave the buttons alone while someone is using them
  $("go").dataset.key = key;
  $("go").replaceChildren(el("span", {}, "Walk to"), ...now.map(({ b }, i) => {
    const button = el("button", { type: "button", class: `who-${i % 5}` }, nameOf(b));
    button.onclick = () => walk.goTo(b.id);
    return button;
  }));
}
/** No 3D here, or the computer took it away: the list says the same things. */
function no3d() { $("views").hidden = true; $("flat").hidden = false; setView("list"); }
function setView(want, keep) {
  view = want === "list" || !walk ? "list" : "walk";
  if (keep) try { localStorage.setItem("office-view", view); } catch { /* only a preference */ }
  document.body.dataset.view = view;
  for (const b of $("views").children) b.setAttribute("aria-pressed", String(b.dataset.view === view));
  draw();
  walk?.show(view === "walk" && Boolean(data));
}
for (const b of $("views").children) b.onclick = () => setView(b.dataset.view, true);

function drawTally(count) {
  const busy = count.working + count.background; // "busy" is both: at work now, or something it started still is
  const parts = [["busy", count.background ? `busy (${count.background} in the background)` : "busy"], ["waiting", "waiting for a person"], ["finished", "finished"], ["idle", "idle"], ["closed", "closed"], ["quiet", "with no recent news"]];
  const tally = parts.filter(([k], i) => count[k] || !i).map(([k, label]) => el("span", { class: k }, el("b", {}, String(k === "busy" ? busy : count[k])), ` ${label}`));
  $("tally").replaceChildren(...tally);
  const said = `${busy} busy, ${count.background} of them running in the background, ${count.waiting} waiting for a person`;
  if ($("announce").textContent !== said) $("announce").textContent = said;
  document.title = `(${busy}) Lootmaxxing - The office`;
}
const finished = () => data.posts.filter((p) => p.kind === "done" || p.kind === "show").slice(0, 4);
const whose = (p) => data.builders.findIndex((b) => b.id === p.by) % 5;
function drawNotes(box) {
  box.replaceChildren(...finished().map((p) => el("a", { class: `note who-${whose(p)}`, href: `./#post-${p.id}` },
    el("b", {}, p.title), el("span", {}, nameOf(data.builders.find((b) => b.id === p.by)), ", ", clock(p.at, "ago")))));
}

function drawSync() {
  const off = misses > 2, slow = Date.now() < limitedUntil;
  $("sync").classList.toggle("off", off || slow);
  $("sync").textContent = off ? "Can't reach GitHub. Still trying." : slow ? "Slower for now" : "Live";
  $("sync").title = slow ? "GitHub is limiting this connection, so news can be 5 to 10 minutes old for a while." : "";
}

/* ---------- staying current ---------- */

async function json(url, options) {
  const r = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw Object.assign(new Error(`${r.status}`), { status: r.status, headers: r.headers });
  return r.json();
}

// The journal page is rebuilt by GitHub, which takes a minute or more. Desks skip that: ask which commit each
// office/<name> branch is on, then read that exact commit, which no cache can hold an old copy of.
async function lookAtDesks() {
  if (Date.now() >= limitedUntil) {
    try {
      const refs = await json(`https://api.github.com/repos/${REPO}/git/matching-refs/heads/office/?t=${Date.now()}`, { cache: "no-store" }); // a plain repeat can get an answer up to a minute old
      const on = new Map(refs.map((r) => [r.ref.slice("refs/heads/office/".length), r.object.sha]));
      for (const id of reports.keys()) if (!on.has(id)) { reports.delete(id); shas.delete(id); } // moved out
      await Promise.all(data.builders.filter((b) => on.has(b.id) && shas.get(b.id) !== on.get(b.id)).map(async (b) => {
        const sha = on.get(b.id);
        const report = readReport(await json(`https://raw.githubusercontent.com/${REPO}/${sha}/office.json`), b.id);
        if (report) reports.set(b.id, newer(reports.get(b.id), report));
        shas.set(b.id, sha);
      }));
      return;
    } catch (e) {
      if (e.status !== 403 && e.status !== 429) throw e;
      const reset = Number(e.headers.get("x-ratelimit-reset")) * 1000;
      limitedUntil = reset > Date.now() ? Math.min(reset, Date.now() + 3_600_000) : Date.now() + 10 * 60_000;
    }
  }
  // Out of questions for this hour: these links have no such limit but can be 5 minutes behind.
  await Promise.all(data.builders.map(async (b) => {
    try {
      const report = readReport(await json(`https://raw.githubusercontent.com/${REPO}/office/${b.id}/office.json`), b.id);
      if (report) reports.set(b.id, newer(reports.get(b.id), report));
    } catch (e) { if (e.status !== 404) throw e; }
  }));
}

async function lookAtJournal() {
  const next = await json(`data.json?t=${Date.now()}`, { cache: "no-store" });
  lastPage = Date.now();
  if (next.app !== app) {
    let seen = null; // the page itself changed: reload once for that version
    try { seen = sessionStorage.getItem("office-app"); sessionStorage.setItem("office-app", next.app); } catch { seen = next.app; }
    if (seen !== next.app) return location.reload();
  }
  if (!data || next.builtAt >= data.builtAt) data = next;
}

let looking = false, opened = false;
async function look() {
  if (looking || document.hidden) return;
  looking = true;
  lastLook = Date.now();
  try {
    if (!data || Date.now() - lastPage > 3 * 60_000) await lookAtJournal();
    await lookAtDesks();
    misses = 0;
  } catch { misses++; } finally { looking = false; }
  draw();
  if (data && !opened) { opened = true; walk?.show(view === "walk"); }
  drawSync();
}
setInterval(() => {
  if (document.hidden) return;
  if (Date.now() - lastLook >= LOOK) return look();
  draw(); // also turns a desk quiet when its news gets old
  drawSync();
  for (const t of document.querySelectorAll("time")) t.textContent = clock(t.dateTime, t.dataset.kind).textContent;
}, 10_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastLook >= LOOK) look(); });
let saved = null;
try { saved = localStorage.getItem("office-view"); } catch { /* blocked: start walking */ }
if (!walk) no3d(); else setView(new URLSearchParams(location.search).get("view") ?? saved);
look();

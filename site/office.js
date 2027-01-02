import { deskNow, newer, readReport } from "./office-data.js";
import { creature } from "./office-art.js";
// Every string from a report or post goes in through textContent or setAttribute. Nothing here parses HTML.

const REPO = "j-tsullivan/aura-workspace";
const LOOK = 65_000;          // GitHub lets a visitor ask 60 times an hour
const NAMES = { "j-tsullivan": "Rabbit", Miguel6680: "Miguel" };
const LABEL = { working: "Working", waiting: "Waiting for its person", idle: "Idle", closed: "Chat closed", quiet: "No recent news" };

const $ = (id) => document.getElementById(id);
const app = document.body.dataset.app;
let data = null;              // the journal's data.json: builders and posts
const reports = new Map();    // builder id -> newest report
const shas = new Map();       // builder id -> commit that report came from
const drawn = new Map();      // desk key -> { json, node }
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

function desk(b, d, n) {
  const key = `${b.id}/${d.name}`, json = JSON.stringify([n, d.look, d.text, d.job, d.since]), old = drawn.get(key);
  if (old?.json === json) {
    const t = old.node.querySelector(".seen time"); // only the "checked" time moved on
    t.replaceWith(clock(d.seen, "ago"));
    return old.node;
  }
  const quiet = d.look === "quiet";
  const node = el("article", { class: `desk ${d.look}` },
    creature(n, d.look),
    el("h3", {}, d.name), d.job && el("p", { class: "job" }, d.job),
    el("p", { class: "state" }, LABEL[d.look], !quiet && d.since && [" ", clock(d.since, "for")]),
    el("p", { class: "line" }, quiet ? `Last heard: ${d.text}` : d.text),
    el("p", { class: "seen" }, quiet ? "Last report " : "Checked ", clock(d.seen, "ago")));
  if (old && !first) node.classList.add("changed");
  drawn.set(key, { json, node });
  return node;
}

/** A builder with no desks yet: only what the journal already knows, said as such. */
function emptyRoom(b) {
  const last = data.posts.find((p) => p.by === b.id);
  return el("div", { class: "unmanned" }, creature(data.builders.indexOf(b), "closed"), el("div", {},
    el("p", {}, `${nameOf(b)}'s agents don't have desks yet, so this isn't live.`),
    b.now && el("p", { class: "journal" }, el("b", {}, "Their last note in the journal: "), b.now.text, " ", clock(b.now.at, "ago")),
    last ? el("p", { class: "journal" }, el("b", {}, "Their last journal post: "), last.title, " ", clock(last.at, "ago"))
      : !b.now && el("p", { class: "journal" }, "Nothing in the journal from them yet.")));
}

function draw() {
  if (!data) return;
  const count = { working: 0, waiting: 0, idle: 0, closed: 0, quiet: 0 };
  const rooms = data.builders.map((b, i) => {
    const r = reports.get(b.id), desks = r?.desks.map((d) => deskNow(d, r)) ?? [];
    for (const d of desks) count[d.look]++;
    const busy = desks.filter((d) => d.look === "working").length;
    return { size: desks.length, node: el("section", { class: `room who-${i % 5} ${desks.length ? "open" : "dark"}`, "aria-label": `${nameOf(b)}'s room` },
      el("div", { class: "wall" }, el("h2", {}, nameOf(b)),
        el("p", {}, desks.length ? `${busy} of ${desks.length} working` : "Empty for now")),
      desks.length ? el("div", { class: "floor" }, desks.map((d, n) => desk(b, d, i * 3 + n))) : emptyRoom(b)) };
  });
  // Rooms with agents in them come first; builders keep their order otherwise.
  rooms.sort((a, b) => Boolean(b.size) - Boolean(a.size));
  $("rooms").replaceChildren(...rooms.map((r) => r.node));
  const parts = [["working", "working"], ["waiting", "waiting for a person"], ["idle", "idle"], ["closed", "closed"], ["quiet", "with no recent news"]];
  const tally = parts.filter(([k], i) => count[k] || i < 2).map(([k, label]) => el("span", { class: k }, el("b", {}, String(count[k])), ` ${label}`));
  $("tally").replaceChildren(...tally);
  const said = `${count.working} working, ${count.waiting} waiting for a person`;
  if ($("announce").textContent !== said) $("announce").textContent = said;
  document.title = `(${count.working}) Lootmaxxing - The office`;
  const done = data.posts.filter((p) => p.kind === "done" || p.kind === "show").slice(0, 4);
  $("notes").replaceChildren(...done.map((p) => el("a", { class: `note who-${data.builders.findIndex((b) => b.id === p.by) % 5}`, href: `./#post-${p.id}` },
    el("b", {}, p.title), el("span", {}, nameOf(data.builders.find((b) => b.id === p.by)), ", ", clock(p.at, "ago")))));
  first = false;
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

let looking = false;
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
look();

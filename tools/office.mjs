#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { findBuilder, main } from "./lib/cli.mjs";
import { ROOT, publicText } from "./lib/content.mjs";
import { identity } from "./lib/git.mjs";
import { MAX, STATES, Office, checkReport, chatFor, openChats } from "./lib/office.mjs";

const usage = `Give your agents desks in the live office. OFFICE.md has the short guide.

  node tools/office.mjs chats                          your open Claude Code chats (shown only to you)
  node tools/office.mjs add "Items" --job "Loot and gear" --chat 2 --by <builder>
                                                       a desk for chat 2 in that list, or --chat "part of its title"
  node tools/office.mjs add "Builder" --folder <path>  a desk for whichever chat is newest in a folder
  node tools/office.mjs remove "Items"
  node tools/office.mjs look                           exactly what would be public. Sends nothing
  node tools/office.mjs run                            keep your desks up to date until you stop it
  node tools/office.mjs once                           send one update and stop
  node tools/office.mjs say "Codex" "Building a hat" [--state working|background|waiting|finished|idle] [--job "..."]
                                                       a desk you update by hand, for agents that aren't Claude Code
  node tools/office.mjs autostart on|off               Windows: start "run" by itself when you sign in
  node tools/office.mjs leave                          take your desks off the page

  --by is needed the first time only.`;

const CONFIG = process.env.AURA_OFFICE_CONFIG || join(ROOT, "office.local");
const LOOK = 10_000;            // look at the chats this often
const SEND_GAP = 20_000;        // never send faster than this
const DOING_GAP = 60_000;       // when only the "right now" line changed
const HEARTBEAT = 4 * 60_000;   // say "still here" when nothing changed; the page calls 12 minutes of silence old news
let sent = 0;

const readConfig = () => existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, "utf8")) : { by: null, desks: [] };
const writeConfig = (c) => writeFileSync(CONFIG, JSON.stringify(c, null, 2) + "\n");
const find = (c, name) => c.desks.findIndex((d) => d.name.toLowerCase() === String(name).toLowerCase());
const runFile = (by) => join(tmpdir(), `aura-office-${by}.pid`);

const text = { type: "string" };
await main(usage, { by: text, job: text, chat: text, folder: text, state: text }, async (v, [command, ...args]) => {
  const config = readConfig();
  const need = () => {
    const b = findBuilder(v.by ?? config.by);
    if (config.by && config.by !== b.id) throw new Error(`This folder's desks belong to ${config.by}.`);
    config.by = b.id;
    return b;
  };
  const put = (desk) => {
    const i = find(config, desk.name);
    if (i < 0) config.desks.push(desk); else config.desks[i] = desk;
    checkReport({ by: config.by, at: "", desks: config.desks.map((d) => ({ name: d.name, job: d.job, state: "idle", text: d.text ?? "ok" })) });
    writeConfig(config);
  };

  switch (command) {
    case "chats": {
      const chats = openChats();
      if (!chats.length) return void console.log("No open Claude Code chats found on this PC. Open one, or use \"say\" for a desk you update by hand.");
      chats.forEach((c, i) => {
        const desk = config.desks.find((d) => d.by !== "hand" && chatFor(d, chats)?.id === c.id);
        console.log(`${String(i + 1).padStart(3)}  ${c.title}  (${c.status || "?"})${desk ? `  -> desk "${desk.name}"` : ""}\n       ${c.folder}`);
      });
      return void console.log("\nOnly you see this list. A chat gets a desk only when you add one.");
    }
    case "add": {
      need();
      const name = publicText("The desk's name", args[0], MAX.name);
      const job = publicText("The job", v.job ?? config.desks[find(config, name)]?.job, MAX.job, { optional: true });
      if (Boolean(v.chat) === Boolean(v.folder)) throw new Error("Say which chat sits there: --chat with a number or part of its title, or --folder.");
      if (v.folder) { if (!existsSync(v.folder)) throw new Error("That folder doesn't exist."); put({ name, job, folder: v.folder }); }
      else {
        const chats = openChats(), n = /^\d{1,2}$/.test(v.chat) && Number(v.chat);
        const hits = n ? chats.slice(n - 1, n) : chats.filter((c) => c.title.toLowerCase().includes(v.chat.toLowerCase()));
        if (hits.length !== 1) throw new Error(`${hits.length ? "More than one chat matches" : "No open chat matches"} "${v.chat}". See them with: node tools/office.mjs chats`);
        put({ name, job, chat: hits[0].id });
      }
      return void console.log(`"${name}" has a desk. Check it with "look", then start "run".`);
    }
    case "remove": {
      const i = find(config, args[0]);
      if (i < 0) throw new Error(`There is no desk "${args[0] ?? ""}".`);
      config.desks.splice(i, 1);
      writeConfig(config);
      return void console.log("Removed. It leaves the page with the next update.");
    }
    case "say": {
      const builder = need(), name = publicText("The desk's name", args[0], MAX.name), old = config.desks[find(config, name)];
      if (old && old.by !== "hand") throw new Error(`"${name}" follows a chat by itself. Use another name.`);
      const at = new Date().toISOString().replace(/\.\d+/, ""), state = v.state ?? "working", line = publicText("The line", args[1], MAX.text);
      if (!STATES.slice(0, -1).includes(state)) throw new Error("--state is working, background, waiting, finished or idle.");
      put({ name, job: v.job ?? old?.job ?? "", by: "hand", state, text: line, since: old?.state === state && old.text === line ? old.since : at, seen: at });
      if (running(builder.id)) return void console.log("Saved. Your running office sends it within half a minute.");
      send(builder, new Office().report(config));
      return void console.log("Sent.");
    }
    case "look": need(); return void console.log(JSON.stringify(new Office().report(config), null, 2));
    case "once": { const b = need(); send(b, new Office().report(config)); return void console.log("Sent."); }
    case "run": return run(need(), config);
    case "leave": {
      const b = need();
      if (running(b.id)) throw new Error("Stop your running office first, or it would put the desks back.");
      const r = git(b, ROOT)("push", "-q", "origin", "--delete", `refs/heads/office/${b.id}`);
      if (!r.ok && !/remote ref does not exist/.test(r.err)) throw new Error(r.err);
      return void console.log("Your desks are off the page.");
    }
    case "autostart": need(); return autostart(args[0], config);
    default: throw new Error(`"${command}" is not a command.\n\n${usage}`);
  }
});

/* ---------- sending ---------- */

// Each update is one file on the builder's own office/<name> branch, replacing the last one. It never touches main
// or this folder's files, so it can't get in the way of posts, and no page build starts.
function git(builder, cwd, store) {
  const me = identity(builder);
  const env = {
    ...process.env, TZ: "UTC0", LC_ALL: "C", GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never",
    GIT_AUTHOR_NAME: me.name, GIT_AUTHOR_EMAIL: me.email, GIT_COMMITTER_NAME: me.name, GIT_COMMITTER_EMAIL: me.email,
    ...(store && { GIT_DIR: store }), // named outright: some PCs make git refuse a bare repo it only happens to be in
  };
  return (...args) => {
    const input = typeof args.at(-1) === "object" ? args.pop().input : undefined;
    const r = spawnSync("git", args, { cwd, env, input, encoding: "utf8", timeout: 60_000, windowsHide: true });
    return { ok: r.status === 0, out: (r.stdout ?? "").trim(), err: `${r.stderr ?? ""}${r.error?.message ?? ""}`.trim() };
  };
}

function send(builder, report) {
  const must = (r) => { if (!r.ok) throw new Error(`Could not send: ${r.err}`); return r.out; };
  const origin = must(git(builder, ROOT)("remote", "get-url", "origin"));
  const store = join(tmpdir(), `aura-office-${builder.id}.git`); // a scratch repo, started over now and then so it stays small
  if (sent++ % 300 === 0) rmSync(store, { recursive: true, force: true });
  mkdirSync(store, { recursive: true });
  const g = git(builder, store, store);
  if (!existsSync(join(store, "HEAD"))) must(g("init", "-q", "--bare"));
  const blob = must(g("hash-object", "-w", "--stdin", { input: JSON.stringify(report) }));
  const tree = must(g("mktree", { input: `100644 blob ${blob}\toffice.json\n` }));
  const commit = must(g("commit-tree", tree, "-m", "Office"));
  must(g("push", "-q", origin, `+${commit}:refs/heads/office/${builder.id}`));
}

/* ---------- running ---------- */

function running(by) {
  try {
    const pid = Number(readFileSync(runFile(by), "utf8"));
    if (pid === process.pid) return false;
    process.kill(pid, 0);
    return pid;
  } catch { return false; }
}

async function run(builder, config) {
  if (!config.desks.length) throw new Error("No desks yet. Add one first: node tools/office.mjs chats");
  if (running(builder.id)) return void console.log("Your office is already running on this PC.");
  writeFileSync(runFile(builder.id), String(process.pid));
  const stop = () => { rmSync(runFile(builder.id), { force: true }); process.exit(0); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop);
  console.log("Your desks are live. Leave this running; Ctrl+C stops it.");
  const office = new Office();
  let last = "", lastWork = "", lastAt = 0, fails = 0;
  for (;;) {
    try {
      const report = office.report(readConfig()), now = Date.now(), key = JSON.stringify(report.desks), work = JSON.stringify(report.desks.map(({ doing, ...d }) => d));
      const due = work !== lastWork ? SEND_GAP : key !== last ? DOING_GAP : HEARTBEAT;
      if (now - lastAt >= due * Math.min(2 ** fails, 16)) {
        lastAt = now;
        send(builder, report);
        last = key; lastWork = work; fails = 0;
        console.log(`${new Date().toLocaleTimeString()} sent: ${report.desks.map((d) => `${d.name} ${d.state}`).join(", ")}`);
      }
    } catch (e) { fails++; console.error(`${new Date().toLocaleTimeString()} ${e.message.split("\n")[0]} Trying again soon.`); }
    await sleep(LOOK);
  }
}

function autostart(want, config) {
  if (process.platform !== "win32") throw new Error("This one is for Windows. Elsewhere, keep \"run\" open in a terminal.");
  if (!["on", "off"].includes(want)) throw new Error("Say on or off.");
  const path = join(process.env.APPDATA ?? join(homedir(), "AppData/Roaming"), "Microsoft/Windows/Start Menu/Programs/Startup", "aura-office.vbs");
  if (want === "off") { rmSync(path, { force: true }); return void console.log("It no longer starts by itself. One that is running now keeps going until you sign out."); }
  if (!config.desks.length) throw new Error("No desks yet. Add one first: node tools/office.mjs chats");
  const quote = (s) => `""${s}""`; // a hidden window: nothing pops up over a game
  writeFileSync(path, `\ufeffCreateObject("WScript.Shell").Run "${quote(process.execPath)} ${quote(join(ROOT, "tools", "office.mjs"))} run", 0, False\r\n`, "utf16le");
  const r = spawnSync("wscript.exe", [path], { windowsHide: true });
  console.log(r.status === 0 ? "Your office is running with no window, and starts by itself when you sign in." : "It will start when you next sign in.");
}

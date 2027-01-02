// A made-up Claude home and a local bare remote stand in for a builder's PC and GitHub.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after, before } from "node:test";
import { HAND_QUIET, QUIET, deskNow, newer, readReport } from "../site/office-data.js";
import { beside, blocked, layout, route, step } from "../site/office-map.js";
import { ROOT } from "../tools/lib/content.mjs";
import { Office, RUNNING, UNKNOWN, held, checkReport, publicStep } from "../tools/lib/office.mjs";

const dir = mkdtempSync(join(tmpdir(), "office-"));
const home = join(dir, "claude"), clone = join(dir, "clone"), remote = join(dir, "remote.git"), temp = join(dir, "temp");
const PRIVATE = "SECRETCHAT";
const log = (id) => join(home, "projects", "p", `${id}.jsonl`);
const status = (pid, o) => writeFileSync(join(home, "sessions", `${pid}.json`), JSON.stringify({ pid, name: `${PRIVATE} title`, cwd: join(dir, PRIVATE), updatedAt: 1000, ...o }));
const line = (type, content, at, more = {}) => JSON.stringify({ type, timestamp: new Date(at).toISOString(), message: { content }, ...more }) + "\n";
const use = (name, input) => [{ type: "text", text: PRIVATE }, { type: "tool_use", id: "x", name, input }];
const T = Date.parse("2027-01-01T10:00:00Z");

before(() => {
  for (const d of [join(home, "sessions"), join(home, "projects", "p"), temp, join(dir, PRIVATE)]) mkdirSync(d, { recursive: true });
});
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

test("step titles show only when every word is plain", () => {
  for (const t of ["Play quests 1 to 5", "Fix Mom's count", "Run all unit tests, then push"]) assert.equal(publicStep(t), t);
  const hidden = {
    "Fix the login exploit": "Fixing something", "Check League is closed": "Running checks", "Ask Samantha about rent": UNKNOWN,
    "Read C:\\Users\\sam\\notes": "Reading and planning", "Build me@example.com": "Building something new", "Play 123456789012": "Playing the game to test it",
    "Build the new hat, Samantha wants it": "Build the new hat", "Test the exploit, then push": "Running checks",
    "Open 12 34 56 78": UNKNOWN, "Fix the password": "Fixing something", "": UNKNOWN,
  };
  for (const [t, want] of Object.entries(hidden)) assert.equal(publicStep(t), want, t);
  assert.equal(publicStep(undefined), UNKNOWN);
});

test("a chat's state and step become a desk, and nothing else gets out", () => {
  const office = new Office({ home, isAlive: (pid) => pid !== 9 });
  const config = { by: "Miguel6680", desks: [{ name: "Hats", job: "Makes hats", chat: "s1" }] };
  const look = () => { const r = office.report(config, T + 600_000); assert.ok(!JSON.stringify(r).includes(PRIVATE)); return r.desks[0]; };
  assert.equal(look().state, "closed");

  status(1, { sessionId: "s1", status: "busy", statusUpdatedAt: T });
  writeFileSync(log("s1"), line("user", PRIVATE, T) + line("assistant", use("mcp__x__update_plan", { items: [
    { content: "Build the new hat", status: "in_progress" }, { content: "Run unit tests", status: "pending" }] }), T + 1000));
  assert.deepEqual([look().state, look().text, look().since], ["working", "Build the new hat", "2027-01-01T10:00:01Z"]);

  assert.deepEqual(look().steps, [{ text: "Build the new hat", state: "now" }, { text: "Run unit tests", state: "next" }]);
  appendFileSync(log("s1"), line("assistant", use("Bash", { command: PRIVATE, description: PRIVATE }), T + 2000));
  assert.equal(look().doing, "Running a command");

  // Half a line is left for the next look.
  const next = line("assistant", use("mcp__x__update_plan", { advance: true }), T + 5000);
  appendFileSync(log("s1"), next.slice(0, 40));
  assert.equal(look().text, "Build the new hat");
  appendFileSync(log("s1"), next.slice(40));
  assert.equal(look().text, "Run unit tests");

  // A new request makes the old step old.
  appendFileSync(log("s1"), line("user", [{ type: "text", text: PRIVATE }], T + 6000));
  assert.equal(look().text, UNKNOWN);

  appendFileSync(log("s1"), line("assistant", use("mcp__x__wrap_up", { recap: PRIVATE, ask: PRIVATE }), T + 7000));
  status(1, { sessionId: "s1", status: "idle", statusUpdatedAt: T + 8000 });
  assert.equal(look().state, "waiting");
  appendFileSync(log("s1"), line("user", PRIVATE, T + 9000) + line("assistant", use("mcp__x__wrap_up", { recap: PRIVATE }), T + 9500));
  assert.deepEqual([look().state, look().text], ["finished", "All its steps are done"]);
  assert.ok(look().steps.every((s) => s.state === "done"));

  status(1, { sessionId: "s1", status: "waiting", waitingFor: PRIVATE });
  assert.equal(look().state, "waiting");
  status(1, { sessionId: "s1", status: "something new" });
  assert.equal(look().state, "closed");
  rmSync(join(home, "sessions", "1.json"));
  status(9, { sessionId: "s1", status: "busy" }); // left behind by a chat that is gone
  assert.equal(look().state, "closed");
  rmSync(join(home, "sessions", "9.json"));
});

test("a background command shows while it is alive, and only then", () => {
  const alive = new Set(), office = new Office({ home, isAlive: () => true, isHeld: (p) => alive.has(p) });
  const look = () => { const r = office.report({ by: "a", desks: [{ name: "Hats", job: "", chat: "bg" }] }, T + 600_000); assert.ok(!JSON.stringify(r).includes(PRIVATE)); return r.desks[0]; };
  const plan = (...states) => use("mcp__x__update_plan", { items: states.map((s, i) => ({ content: `Play quest ${i + 1}`, status: s })) });
  const start = (id, description, at) => line("assistant", [{ type: "tool_use", id, name: "Bash", input: { command: PRIVATE, description, run_in_background: true } }], at)
    + line("user", [{ type: "tool_result", tool_use_id: id, content: PRIVATE }], at + 500, { toolUseResult: { backgroundTaskId: id, backgroundOutputPath: `${PRIVATE}/${id}` } });
  const end = (ask) => line("assistant", use("mcp__x__wrap_up", { recap: PRIVATE, ...(ask && { ask }) }), T + 9000);

  status(5, { sessionId: "bg", status: "idle", statusUpdatedAt: T + 9000 });
  alive.add(`${PRIVATE}/r1`);
  writeFileSync(log("bg"), line("user", PRIVATE, T) + line("assistant", plan("completed", "in_progress"), T + 1000) + start("r1", "Play ten test fights", T + 2000) + end());
  assert.deepEqual([look().state, look().text, look().since], ["background", "Play ten test fights", "2027-01-01T10:00:02Z"]);
  assert.deepEqual(look().steps.map((s) => s.state), ["done", "now"]); // the run is that step, still going

  // It dies without a word in the log: no longer running, even if something else takes the file later.
  alive.clear();
  assert.deepEqual([look().state, look().text], ["finished", "All its steps are done"]);
  alive.add(`${PRIVATE}/r1`);
  assert.equal(look().state, "finished");

  // A label that isn't plain stays private, and a question to its person still comes first.
  alive.add(`${PRIVATE}/r2`);
  appendFileSync(log("bg"), start("r2", PRIVATE, T + 10_000));
  assert.deepEqual([look().state, look().text], ["background", RUNNING]);
  appendFileSync(log("bg"), end(PRIVATE));
  assert.deepEqual([look().state, look().doing], ["waiting", RUNNING]);

  // While its own turn runs it is simply working, and steps never started don't count as finished.
  status(5, { sessionId: "bg", status: "busy", statusUpdatedAt: T + 11_000 });
  assert.equal(look().state, "working");
  alive.clear();
  appendFileSync(log("bg"), line("user", PRIVATE, T + 12_000) + line("assistant", plan("completed", "in_progress", "pending"), T + 13_000) + end());
  status(5, { sessionId: "bg", status: "idle", statusUpdatedAt: T + 14_000 });
  assert.deepEqual([look().state, look().text], ["idle", "Stopped with steps left"]);
  rmSync(join(home, "sessions", "5.json"));
});

test("a real command is seen alive, and not after it is killed", { skip: process.platform !== "win32" && "only Windows can tell" }, async () => {
  const path = join(dir, "run.output"), fd = openSync(path, "w");
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: ["ignore", fd, fd], windowsHide: true });
  closeSync(fd);
  const gone = new Promise((done) => child.on("exit", done));
  assert.equal(held(path), true);
  child.kill("SIGKILL"); await gone;
  for (let i = 0; i < 50 && held(path); i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(held(path), false);
  assert.equal(held(join(dir, "never.output")), false);
});

test("reads the step lists of terminal chats too", () => {
  const office = new Office({ home, isAlive: () => true });
  const text = (id) => office.report({ by: "Miguel6680", desks: [{ name: "A", chat: id }] }, T).desks[0].text;
  status(2, { sessionId: "s2", status: "busy" }); status(3, { sessionId: "s3", status: "busy" });
  writeFileSync(log("s2"), line("user", PRIVATE, T) + line("assistant", use("TodoWrite", { todos: [{ content: "Fix the hat", status: "in_progress" }] }), T + 1));
  writeFileSync(log("s3"), line("user", PRIVATE, T) + line("assistant", use("TaskCreate", { subject: "Build one sword" }), T + 1) + line("assistant", use("TaskUpdate", { taskId: "1", status: "in_progress" }), T + 2));
  assert.equal(text("s2"), "Fix the hat"); assert.equal(text("s3"), "Build one sword");
  for (const n of [2, 3]) rmSync(join(home, "sessions", `${n}.json`));
});

test("private-looking names and lines are refused", () => {
  const report = (d) => checkReport({ by: "a", at: "", desks: [{ name: "A", job: "", state: "idle", text: "ok", ...d }] });
  assert.throws(() => report({ name: "a@b.co" }), /email/);
  assert.throws(() => report({ text: "in C:\\Users\\sam" }), /file path/);
  assert.throws(() => report({ state: "sleeping" }), /not a state/);
  assert.deepEqual(Object.keys(report({ folder: PRIVATE }).desks[0]), ["name", "job", "state", "text"]);
});

test("the page calls old news old, and never goes backwards", () => {
  const at = new Date(T).toISOString(), report = { v: 1, by: "a", at, desks: [{ name: "A", state: "working", text: "x" }, { name: "B", state: "working", text: "y", seen: at }] };
  const r = readReport(report, "a"), look = (i, later) => deskNow(r.desks[i], r, T + later).look;
  assert.equal(look(0, QUIET - 1000), "working"); assert.equal(look(0, QUIET + 1000), "quiet");
  assert.equal(look(1, QUIET + 1000), "working"); assert.equal(look(1, HAND_QUIET + 1000), "quiet");
  for (const bad of [null, {}, { ...report, by: "b" }, { ...report, at: "soon" }, { ...report, desks: 4 }]) assert.equal(readReport(bad, "a"), null);
  const late = { at: new Date(T + 1).toISOString() };
  assert.equal(newer(r, late), late); assert.equal(newer(late, r), late); assert.equal(newer(undefined, r), r);
});

test("Rabbit and Miguel can each set up, send and leave, and main is untouched", () => {
  const git = (cwd, ...a) => { const r = spawnSync("git", a, { cwd, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  for (const f of ["content", "tools", "package.json", ".gitignore"]) cpSync(join(ROOT, f), join(clone, f), { recursive: true });
  git(dir, "init", "-q", "--bare", "-b", "main", remote);
  git(clone, "init", "-q", "-b", "main"); git(clone, "add", "-A");
  git(clone, "-c", "user.name=t", "-c", "user.email=real@example.com", "commit", "-qm", "start");
  git(clone, "remote", "add", "origin", remote); git(clone, "push", "-q", "origin", "main");
  git(clone, "config", "user.email", "real@example.com");
  const main = git(remote, "rev-parse", "main");
  status(process.pid, { sessionId: "s4", status: "busy", name: "Hat maker" });

  for (const [by, file] of [["j-tsullivan", "one.local"], ["Miguel6680", "two.local"]]) {
    const run = (...a) => {
      const r = spawnSync(process.execPath, [join(clone, "tools/office.mjs"), ...a], { encoding: "utf8", env: { ...process.env, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "safe.bareRepository", GIT_CONFIG_VALUE_0: "explicit", CLAUDE_CONFIG_DIR: home, AURA_OFFICE_CONFIG: join(clone, file), TEMP: temp, TMP: temp, TMPDIR: temp } });
      return { code: r.status, out: r.stdout + r.stderr };
    };
    const ok = (...a) => { const r = run(...a); assert.equal(r.code, 0, r.out); return r.out; };
    const live = () => JSON.parse(git(remote, "show", `office/${by}:office.json`));
    assert.match(ok("chats"), /1 {2}Hat maker/);
    assert.match(run("add", "Hats", "--chat", "1").out, /Say who this is for/);
    assert.match(run("add", "Hats", "--chat", "nothing", "--by", by).out, /No open chat matches/);
    ok("add", "Hats", "--job", "Makes hats", "--chat", "hat maker", "--by", by);
    ok("add", "Folder", "--folder", join(dir, PRIVATE));
    assert.match(ok("look"), /"state": "working"/);
    ok("once");
    assert.deepEqual(live().desks.map((d) => [d.name, d.state]), [["Hats", "working"], ["Folder", "closed"]]); // one chat never fills two desks
    ok("remove", "Folder");
    ok("say", "Codex", "Building a hat", "--state", "waiting");
    assert.deepEqual(live().desks.map((d) => [d.name, d.state]), [["Hats", "working"], ["Codex", "waiting"]]);
    assert.match(run("say", "Codex", "mail a@b.co").out, /email/);
    assert.match(run("say", "Hats", "hello").out, /follows a chat by itself/);
    assert.ok(!JSON.stringify(live()).includes(PRIVATE));
    const who = git(remote, "log", "--format=%ae %ce", `office/${by}`);
    assert.match(who, new RegExp(`^\\d+\\+${by}@users\\.noreply\\.github\\.com \\d+\\+${by}@users\\.noreply\\.github\\.com$`)); // one commit, no real address
    assert.equal(git(clone, "status", "--porcelain"), "");
    ok("leave");
    assert.ok(!git(remote, "branch").includes(by));
  }
  assert.equal(git(remote, "rev-parse", "main"), main);
  assert.ok(existsSync(join(clone, "one.local")) && readFileSync(join(clone, "two.local"), "utf8").includes("Miguel6680"));
});

test("every desk and the notice board can be walked to, however many desks there are", () => {
  for (const sizes of [[0, 0, 0], [2, 8, 0], [1, 1, 1], [5, 24, 7], [24, 3, 16], [4], [3, 9, 1, 2, 12]]) {
    const map = layout(sizes.map((n, i) => ({ id: `r${i}`, desks: Array(n).fill({}) })));
    assert.ok(!blocked(map, map.start.x, map.start.y), "the start is free");
    assert.equal(map.spots.length, sizes.reduce((sum, n) => sum + Math.max(1, n), 0));
    for (const [goal, want] of [...map.spots.map((s, i) => [s.front, { spot: i }]), [map.board.front, { board: true }], ...map.rooms.map((r) => [r.inside, undefined])]) {
      // Walk it the way the page does, in small steps, so corners that only look clear are caught.
      let at = { ...map.start };
      for (const p of route(map, at, goal)) for (let n = 0; n < 2000 && Math.hypot(p.x - at.x, p.y - at.y) > 0.03; n++) {
        const d = Math.hypot(p.x - at.x, p.y - at.y);
        at = step(map, at, (p.x - at.x) / d * 0.04, (p.y - at.y) / d * 0.04);
      }
      assert.ok(Math.hypot(goal.x - at.x, goal.y - at.y) < 0.1, `reached ${JSON.stringify(goal)} of ${sizes}`);
      if (want) { const face = want.board ? map.board.face : map.spots[want.spot].face; assert.deepEqual(beside(map, at, Math.atan2(face.x - at.x, at.y - face.y)), want); }
    }
  }
});

test("walls hold, and a click inside one goes as near as it can", () => {
  const map = layout([{ id: "a", desks: [] }, { id: "b", desks: [{}, {}] }]);
  let at = map.start;
  for (const [dx, dy] of [[0, 90], [-90, 0], [0, -90], [90, 0]]) { at = step(map, at, dx, dy); assert.ok(!blocked(map, at.x, at.y)); }
  assert.ok(at.x < map.w && at.y > 0);
  for (const goal of [{ x: -50, y: -50 }, { x: 5, y: 5 }, { x: map.w + 4, y: 3 }]) { const last = route(map, map.start, goal).at(-1); assert.ok(last && !blocked(map, last.x, last.y)); }
});

// Three clones and a local bare remote stand in for three PCs and GitHub.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after, before } from "node:test";
import { deflateSync } from "node:zlib";
import { ROOT } from "../tools/lib/content.mjs";

const dir = mkdtempSync(join(tmpdir(), "aura-"));
const [remote, joe, doug, miguel] = ["remote.git", "joe", "doug", "miguel"].map((n) => join(dir, n));
const git = (cwd, ...a) => {
  const r = spawnSync("git", a, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${a.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const run = (cwd, tool, ...a) => new Promise((done) => {
  const p = spawn(process.execPath, [join(cwd, "tools", tool), ...a], { cwd: dir });
  let out = "";
  p.stdout.on("data", (d) => out += d); p.stderr.on("data", (d) => out += d);
  p.on("close", (code) => done({ code, out }));
});
const postTo = (cwd, by, title, ...more) => run(cwd, "post.mjs", "--by", by, "--title", title, "--text", "Test text.", ...more);
const titles = (cwd) => {
  const r = spawnSync(process.execPath, [join(cwd, "tools/build.mjs"), "--strict"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return JSON.parse(readFileSync(join(cwd, "dist/data.json"), "utf8")).posts.map((p) => p.title);
};

before(() => {
  for (const f of ["content", "site", "tools", "package.json", ".gitignore", ".gitattributes"]) cpSync(join(ROOT, f), join(joe, f), { recursive: true });
  git(dir, "init", "-q", "--bare", "-b", "main", remote);
  git(joe, "init", "-q", "-b", "main");
  git(joe, "add", "-A");
  git(joe, "-c", "user.name=t", "-c", "user.email=1+t@users.noreply.github.com", "commit", "-qm", "start");
});
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

test("without a remote it saves locally and says so", async () => {
  const r = await postTo(joe, "Joe", "No remote yet");
  assert.equal(r.code, 0, r.out); assert.match(r.out, /no GitHub remote/);
  git(joe, "remote", "add", "origin", remote);
  assert.equal((await run(joe, "status.mjs", "sync", "--by", "Joe")).code, 0); // first push to an empty remote
  git(dir, "clone", "-q", remote, doug); git(dir, "clone", "-q", remote, miguel);
});

test("posts made at the same moment from three clones all land", async () => {
  const rs = await Promise.all([1, 2, 3].flatMap((n) => [postTo(joe, "Joe", `Joe ${n}`), postTo(doug, "DabberDoug", `Doug ${n}`), postTo(miguel, "Miguel6680", `Miguel ${n}`)]));
  for (const r of rs) assert.equal(r.code, 0, r.out);
  git(joe, "pull", "-q", "--rebase");
  const all = titles(joe);
  for (const n of [1, 2, 3]) for (const who of ["Joe", "Doug", "Miguel"]) assert.ok(all.includes(`${who} ${n}`), `${who} ${n}`);
});

test("a rejected push is retried on top of the other post", async () => {
  // This hook makes the other PC win the race: it lands a commit just before our first push.
  const other = join(dir, "other"); git(dir, "clone", "-q", remote, other);
  writeFileSync(join(other, "content/x.txt"), "x"); git(other, "add", "-A");
  git(other, "-c", "user.name=t", "-c", "user.email=1+t@users.noreply.github.com", "commit", "-qm", "sneaks in first");
  const hook = join(doug, ".git/hooks/pre-push"), slash = (p) => p.replaceAll("\\", "/");
  writeFileSync(hook, `#!/bin/sh\nif [ ! -f "${slash(dir)}/raced" ]; then touch "${slash(dir)}/raced"; unset GIT_DIR; git -C "${slash(other)}" push -q origin HEAD:main; fi\nexit 0\n`, { mode: 0o755 });
  const r = await postTo(doug, "DabberDoug", "After the race");
  rmSync(hook);
  assert.equal(r.code, 0, r.out);
  assert.ok(existsSync(join(dir, "raced")));
  const log = git(remote, "log", "main", "--format=%s");
  assert.match(log, /After the race/); assert.match(log, /sneaks in first/);
});

test("both agents changing the same step at once doesn't get stuck", async () => {
  const rs = await Promise.all([run(joe, "status.mjs", "check", "m0-doug-pc", "--by", "Joe"), run(doug, "status.mjs", "check", "m0-doug-pc", "--by", "DabberDoug")]);
  for (const r of rs) assert.equal(r.code, 0, r.out);
  git(joe, "pull", "-q", "--rebase"); titles(joe);
});

test("other work in the folder is left alone", async () => {
  writeFileSync(join(joe, "README.md"), "half-finished"); git(joe, "add", "README.md");
  const file = join(joe, "package.json"), was = readFileSync(file, "utf8"); writeFileSync(file, was + "\n");
  const r = await postTo(joe, "Joe", "Only my files", "--no-push");
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(git(joe, "show", "--name-only", "--format=", "HEAD").split("\n").length, 1);
  assert.match(git(joe, "status", "--short"), /README/); assert.match(git(joe, "status", "--short"), /package/);
  assert.equal(git(joe, "rev-list", "--count", "origin/main..HEAD"), "1"); // --no-push really didn't
  assert.equal((await run(joe, "status.mjs", "sync", "--by", "Joe")).code, 0);
  assert.match(readFileSync(join(joe, "README.md"), "utf8"), /half/);
  writeFileSync(file, was); git(joe, "rm", "-qf", "README.md");
});

test("a screenshot shows up in the build under a safe name, without its metadata", async () => {
  const c = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, "latin1"); d.copy(b, 8); return b; };
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), c("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])), c("tEXt", Buffer.from("a\0PRIVATE")), c("IDAT", deflateSync(Buffer.alloc(4))), c("IEND", Buffer.alloc(0))]);
  const from = join(dir, "My Private Name.png"); writeFileSync(from, png);
  assert.equal((await postTo(joe, "Joe", "No alt", "--shot", from)).code, 1);
  const r = await postTo(joe, "Joe", "With a picture", "--shot", from, "--alt", "A test square");
  assert.equal(r.code, 0, r.out);
  titles(joe);
  const post = JSON.parse(readFileSync(join(joe, "dist/data.json"), "utf8")).posts.find((p) => p.title === "With a picture");
  assert.match(post.shots[0].file, /^\d{8}t\d{6}z-j-tsullivan-[0-9a-f]{6}-1\.png$/);
  assert.ok(!readFileSync(join(joe, "dist/shots", post.shots[0].file)).includes("PRIVATE"));
});

test("private text is refused and leaves nothing behind", async () => {
  const head = git(joe, "rev-parse", "HEAD");
  for (const bad of ["write to sam@example.com", "ghp_" + "a1B2".repeat(9), "it is in C:\\Users\\sam\\game"]) {
    const r = await run(joe, "post.mjs", "--by", "Joe", "--title", "x", "--text", bad);
    assert.equal(r.code, 1); assert.match(r.out, /nothing was posted/);
    assert.equal((await run(joe, "status.mjs", "now", bad, "--by", "Joe")).code, 1);
  }
  assert.equal(git(joe, "rev-parse", "HEAD"), head); assert.equal(git(joe, "status", "--short"), "");
});

test("post text can't break out of the page's data", async () => {
  assert.equal((await postTo(joe, "Joe", "</script><script>x()</script>", "--no-push")).code, 0);
  titles(joe);
  const countScripts = folder => readFileSync(join(joe, folder, "index.html"), "utf8").match(/<\/script>/g).length;
  assert.equal(countScripts("dist"), countScripts("site"));
});

test("commits only ever carry noreply addresses", async () => {
  for (const e of git(remote, "log", "main", "--format=%ae%n%ce").split("\n")) assert.match(e, /@users\.noreply\.github\.com$/);
  git(joe, "-c", "user.name=t", "-c", "user.email=real@example.com", "commit", "-q", "--allow-empty", "-m", "oops");
  const r = await run(joe, "status.mjs", "sync", "--by", "Joe");
  assert.equal(r.code, 1); assert.match(r.out, /real email/);
  git(joe, "reset", "-q", "--soft", "HEAD~1");
});

test("status commands", async () => {
  const s = async (...a) => { const r = await run(joe, "status.mjs", ...a, "--by", "Joe", "--no-push"); assert.equal(r.code, 0, `${a}: ${r.out}`); return r.out; };
  await s("now", "Testing things", "--agent", "codex"); await s("now", "--clear");
  await s("step", "Write the design", "--milestone", "1"); await s("milestone", "0", "done");
  await s("wait", "Pick a name", "--for", "everyone"); await s("play", "--clear"); assert.match(await s("play", "--clear"), /Nothing changed/);
  titles(joe);
  const d = JSON.parse(readFileSync(join(joe, "dist/data.json"), "utf8"));
  assert.ok(d.milestones[0].done);
  const step = d.milestones[1].steps.find((x) => x.text === "Write the design"); assert.ok(step);
  assert.deepEqual(d.playable, []); assert.equal(d.waiting.at(-1).for.length, 3);
  await s("unwait", d.waiting.at(-1).id); await s("unstep", step.id); await s("milestone", "0", "open");
  assert.equal((await run(joe, "status.mjs", "check", "../x", "--by", "Joe")).code, 1);
});

test("a fourth builder is one line in one file", async () => {
  const list = join(joe, "content/builders.json");
  assert.equal((await postTo(joe, "Fourth", "Too early")).code, 1);
  writeFileSync(list, readFileSync(list, "utf8").replace(/ }\n]/, ' },\n  { "id": "Fourth", "name": "Fourth", "githubId": 4 }\n]'));
  assert.equal((await postTo(joe, "Fourth", "Hello from four", "--no-push")).code, 0);
  assert.equal((await run(joe, "status.mjs", "now", "Saying hello", "--by", "Fourth", "--no-push")).code, 0);
  assert.ok(titles(joe).includes("Hello from four"));
  assert.equal(JSON.parse(readFileSync(join(joe, "dist/data.json"), "utf8")).builders[3].now.text, "Saying hello");
});

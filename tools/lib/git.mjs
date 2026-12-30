// Saves a change so every builder's agents can post at the same time:
// pull first, write, commit only our own files, push, and replay on top if someone else got there first.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { ROOT } from "./content.mjs";

const NOREPLY = /@users\.noreply\.github\.com$/i;
const TRIES = 6;

export const identity = (builder) => ({ name: builder.id, email: `${builder.githubId}+${builder.id}@users.noreply.github.com` });

export function gitFor(builder) {
  const me = identity(builder);
  const env = {
    ...process.env,
    // The builder's public GitHub address and UTC, so a commit never shows a real email or time zone.
    GIT_AUTHOR_NAME: me.name, GIT_AUTHOR_EMAIL: me.email,
    GIT_COMMITTER_NAME: me.name, GIT_COMMITTER_EMAIL: me.email,
    TZ: "UTC0", LC_ALL: "C", GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true",
  };
  return (...args) => {
    const r = spawnSync("git", args, { cwd: ROOT, env, encoding: "utf8", timeout: 180_000 });
    if (r.error?.code === "ENOENT") throw new Error("git is not installed or not on PATH.");
    return { ok: r.status === 0, out: (r.stdout ?? "").trim(), err: `${r.stderr ?? ""}${r.error?.message ?? ""}`.trim() };
  };
}

/**
 * write() runs after the pull, changes files on disk and returns { files, message, created }, or null for no change.
 * Returns { state: "pushed" | "local" }.
 */
export async function publish({ builder, push = true, write }) {
  const git = gitFor(builder);
  const top = git("rev-parse", "--show-toplevel");
  if (!top.ok || resolve(top.out).toLowerCase() !== resolve(ROOT).toLowerCase()) {
    throw new Error("The aura-workspace folder is not a git repository. Clone it with git first.");
  }
  const branch = git("symbolic-ref", "--short", "HEAD").out;
  if (branch !== "main") throw new Error(`This folder is on "${branch || "no branch"}". The page is built from main: run "git switch main" first.`);

  return withLock(git, async () => {
    const remote = git("remote").out.split(/\s+/).includes("origin");
    if (push && remote) {
      const pulled = pull(git);
      if (!pulled.ok) {
        if (!pulled.offline) throw new Error(`Could not bring in the latest posts, so nothing was written.\n${pulled.err}`);
        console.warn("Could not reach GitHub. Saving on this PC first.");
      }
    }
    if (write) {
      const { files = [], message, created = [] } = write() ?? {};
      const added = files.length ? git("add", "-A", "--", ...files) : { ok: true };
      const same = !files.length || added.ok && git("diff", "--cached", "--quiet", "--", ...files).ok;
      if (same) console.log("Nothing changed: it already said that.");
      else {
        const done = added.ok ? git("commit", "-q", "-m", message, "--", ...files) : added;
        if (!done.ok) {
          git("reset", "-q", "--", ...files);
          for (const f of created) rmSync(join(ROOT, f), { force: true });
          throw new Error(`git could not save the change.\n${done.err || done.out}`);
        }
      }
    }
    if (!push) {
      console.log("Saved and committed on this PC only (--no-push). Publish later with: node tools/status.mjs sync --by " + builder.id);
      return { state: "local" };
    }
    if (!remote) {
      console.log("Saved and committed on this PC only: this folder has no GitHub remote named \"origin\" yet, so there is nowhere to push. Nothing is wrong with the post.");
      return { state: "local" };
    }
    return pushWithRetry(git, builder);
  });
}

function pull(git) {
  const fetched = git("fetch", "-q", "origin");
  if (!fetched.ok) return { ok: false, offline: true, err: fetched.err };
  if (!git("rev-parse", "-q", "--verify", "refs/remotes/origin/main").ok) return { ok: true }; // brand-new empty remote
  // "theirs" during a rebase is the commit being replayed: if two agents changed the same
  // status line in the same moment, the later one wins instead of stopping on a conflict.
  const r = git("rebase", "-q", "--autostash", "-X", "theirs", "refs/remotes/origin/main");
  if (r.ok) return { ok: true };
  git("rebase", "--abort");
  return { ok: false, offline: false, err: r.err || r.out };
}

async function pushWithRetry(git, builder) {
  const later = `It is committed on this PC. Try again with: node tools/status.mjs sync --by ${builder.id}`;
  for (let n = 1; n <= TRIES; n++) {
    const known = git("rev-parse", "-q", "--verify", "refs/remotes/origin/main").ok;
    const range = known ? ["refs/remotes/origin/main..HEAD"] : ["HEAD"];
    const emails = git("log", "--format=%ae%n%ce", ...range).out.split("\n").filter(Boolean);
    if (emails.some((e) => !NOREPLY.test(e) && e.toLowerCase() !== "noreply@github.com")) {
      throw new Error(`Not pushed: an unpushed commit in this folder carries a real email address, which would become public. Run "node tools/status.mjs setup --by ${builder.id}", then redo that commit.`);
    }
    const r = git("push", "-q", "-u", "origin", "HEAD:refs/heads/main");
    if (r.ok) {
      console.log("Published. The page updates by itself about a minute after GitHub finishes building.");
      return { state: "pushed" };
    }
    if (!/rejected|non-fast-forward|fetch first|cannot lock ref|failed to update ref/i.test(r.err) || /protected branch|GH0\d\d/i.test(r.err)) {
      throw new Error(`GitHub did not accept the push. ${later}\n${r.err}`);
    }
    await sleep(300 * n + Math.random() * 700);
    const pulled = pull(git);
    if (!pulled.ok) throw new Error(`Another post landed first and git could not combine the two. ${later}\n${pulled.err}`);
  }
  throw new Error(`Other posts kept landing first (${TRIES} tries). ${later}`);
}

async function withLock(git, run) {
  const lock = join(resolve(ROOT, git("rev-parse", "--git-dir").out), "aura-post.lock");
  for (const start = Date.now(); ;) {
    try { mkdirSync(lock); break; } catch (e) {
      if (e.code !== "EEXIST" && e.code !== "EPERM") throw e;
      let age = 0;
      try { age = Date.now() - statSync(lock).mtimeMs; } catch { /* just released */ }
      if (age > 15 * 60_000) rmSync(lock, { recursive: true, force: true });
      else if (Date.now() - start > 90_000) throw new Error("Another agent on this PC is still posting from this folder. Try again in a minute.");
      else await sleep(200);
    }
  }
  try { return await run(); } finally { rmSync(lock, { recursive: true, force: true }); }
}

export function writeJson(path, value) {
  const full = join(ROOT, path);
  mkdirSync(dirname(full), { recursive: true });
  const existed = existsSync(full);
  writeFileSync(full, JSON.stringify(value, null, 2) + "\n");
  return !existed;
}

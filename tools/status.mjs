#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { currentMilestone, findAgent, findBuilder, findMilestone, main, milestones } from "./lib/cli.mjs";
import { LIMITS, ROOT, file, publicText, readBuilders, readFolder, readJson, slug } from "./lib/content.mjs";
import { gitFor, identity, publish, writeJson } from "./lib/git.mjs";

const usage = `Change what the page says about status. Every command except "list" needs --by <builder>.

  node tools/status.mjs list                                  show everything with its id
  node tools/status.mjs now "..." [--agent Claude]            what your agent is working on
  node tools/status.mjs now --clear                           not working on anything
  node tools/status.mjs check <step-id>                       tick a checklist step ("uncheck" undoes it)
  node tools/status.mjs step "..." [--milestone 1]            add a checklist step
  node tools/status.mjs unstep <step-id>                      remove a checklist step
  node tools/status.mjs milestone <number> done|open          finish or reopen a milestone
  node tools/status.mjs wait "..." --for <builder>|everyone   something only a person can do
  node tools/status.mjs unwait <wait-id>                      it's sorted, remove it
  node tools/status.mjs play "..." [--where "..."]            what can be played in your builder's game now
  node tools/status.mjs play --clear                          nothing playable there
  node tools/status.mjs sync                                  push anything saved on this PC
  node tools/status.mjs setup                                 once per clone: use your GitHub noreply email here

  --no-push    commit on this PC only`;

const text = { type: "string" };
await main(usage, {
  by: text, for: text, milestone: text, agent: text, where: text,
  clear: { type: "boolean" }, "no-push": { type: "boolean" },
}, async (v, [command, ...args]) => {
  if (command === "list") return list();
  const known = ["now", "check", "uncheck", "step", "unstep", "milestone", "wait", "unwait", "play", "sync", "setup"];
  if (!known.includes(command)) throw new Error(`"${command}" is not a command.\n\n${usage}`);
  const most = command === "milestone" ? 2 : 1;
  if (args.length > most) throw new Error(`Did not understand "${args[most]}". Put quotes around text that has spaces.`);

  const builder = findBuilder(v.by);
  const at = new Date().toISOString().replace(/\.\d+/, "");
  const save = (write) => publish({ builder, push: !v["no-push"], write });
  const put = (path, value, message) => save(() => {
    const created = writeJson(path, typeof value === "function" ? value() : value) ? [path] : [];
    return { files: [path], created, message };
  });
  const need = (kind, id) => {
    const path = /^[a-z0-9-]+$/i.test(id ?? "") && file[kind](id);
    if (!path || !existsSync(join(ROOT, path))) throw new Error(`There is no "${id ?? ""}". See the ids with: node tools/status.mjs list`);
    return path;
  };
  const remove = (kind, id, message) => save(() => {
    const path = need(kind, id);
    rmSync(join(ROOT, path));
    return { files: [path], message };
  });
  const clear = (path, message) => save(() => {
    if (!existsSync(join(ROOT, path))) return null;
    rmSync(join(ROOT, path));
    return { files: [path], message };
  });
  const newId = (words) => `${slug(words)}-${randomBytes(2).toString("hex")}`;

  switch (command) {
    case "now": {
      const path = file.now(builder.id);
      if (v.clear) return clear(path, `Now: ${builder.id} stopped`);
      return put(path, { text: publicText("The text", args[0], LIMITS.now), at, ...(v.agent !== undefined && { agent: findAgent(v.agent) }) }, `Now: ${builder.id}`);
    }
    case "check": case "uncheck":
      return save(() => {
        const path = need("step", args[0]);
        const step = readJson(path);
        writeJson(path, { ...step, done: command === "check" ? (step.done || at) : false });
        return { files: [path], message: `${command === "check" ? "Tick" : "Untick"}: ${step.text}` };
      });
    case "step": {
      const words = publicText("The step", args[0], LIMITS.step);
      const milestone = findMilestone(v.milestone).number;
      return put(file.step(newId(`m${milestone} ${words}`)), () => ({
        milestone, order: Math.max(0, ...readFolder("checklist").filter((s) => s.milestone === milestone).map((s) => s.order)) + 10, text: words, done: false,
      }), `Step: ${words}`);
    }
    case "unstep": return remove("step", args[0], `Remove step: ${args[0]}`);
    case "milestone": {
      if (!args[0] || !["done", "open"].includes(args[1])) throw new Error("Say which milestone and how it stands, such as: milestone 0 done");
      const m = findMilestone(args[0]), path = file.milestone(m.number);
      return put(path, () => ({ ...readJson(path), done: args[1] === "done" ? at : false }), `Milestone ${m.number} ${args[1]}`);
    }
    case "wait": {
      const words = publicText("The text", args[0], LIMITS.wait);
      const all = readBuilders();
      const who = v.for?.toLowerCase() === "everyone" ? all.map((b) => b.id)
        : [...new Set((v.for ?? "").split(",").map((n) => findBuilder(n.trim(), "--for").id))];
      return put(file.wait(newId(words)), { for: who, text: words, at, by: builder.id }, `Waiting: ${words}`);
    }
    case "unwait": return remove("wait", args[0], `Sorted: ${args[0]}`);
    case "play": {
      const path = file.play(builder.id);
      if (v.clear) return clear(path, `Playable: nothing in ${builder.id}'s game`);
      return put(path, {
        text: publicText("The text", args[0], LIMITS.play),
        where: publicText("--where", v.where ?? `${builder.name}'s dev game`, LIMITS.where), at, by: builder.id,
      }, `Playable: ${builder.id}`);
    }
    case "sync": return publish({ builder });
    case "setup": {
      const me = identity(builder), git = gitFor(builder);
      for (const [key, value] of [["user.name", me.name], ["user.email", me.email]]) {
        const r = git("config", "--local", key, value);
        if (!r.ok) throw new Error(`git could not change its settings.\n${r.err}`);
      }
      return void console.log(`Commits from this folder now use ${me.name} and GitHub's noreply address.`);
    }
  }
});

function list() {
  const steps = readFolder("checklist").sort((a, b) => a.order - b.order), all = milestones(), current = currentMilestone(all);
  for (const m of all) {
    console.log(`\n${m.number}. ${m.name}: ${m.done ? "done" : m === current ? "current" : "not started"}`);
    for (const s of steps.filter((s) => s.milestone === m.number)) console.log(`   [${s.done ? "x" : " "}] ${s.id}  ${s.text}`);
  }
  console.log("\nWorking on now");
  const doing = readFolder("now");
  for (const b of readBuilders()) console.log(`   ${b.id}: ${doing.find((n) => n.id === b.id)?.text ?? "nothing set"}`);
  console.log("\nWaiting on a person");
  for (const w of readFolder("waiting")) console.log(`   ${w.id}  (${w.for.join(", ")}) ${w.text}`);
  console.log("\nPlayable now");
  for (const p of readFolder("playable")) console.log(`   ${p.where}: ${p.text}`);
}

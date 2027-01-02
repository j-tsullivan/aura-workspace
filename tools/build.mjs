#!/usr/bin/env node
// Builds the public site into dist/ from content/ and site/.
//   node tools/build.mjs            leaves out anything unsafe or broken and warns
//   node tools/build.mjs --strict   fails instead
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { LIMITS, ROOT, checkPost, file, publicText, readBuilders, readFolder } from "./lib/content.mjs";

const hash = (...parts) => parts.reduce((h, p) => h.update(p), createHash("sha256")).digest("hex").slice(0, 12);

export function build({ out = join(ROOT, "dist") } = {}) {
  const problems = [];
  const keep = (folder, check) => readFolder(folder, problems).filter((item) => {
    try { check(item); return true; } catch (e) {
      problems.push(`content/${folder}/${item.id}.json left out: ${e.message}`);
      return false;
    }
  });

  const milestones = keep("milestones", (m) => {
    if (!Number.isInteger(m.number)) throw new Error("no number");
    for (const k of ["name", "goal", "exit"]) publicText(k, m[k], 300);
  }).sort((a, b) => a.number - b.number);
  if (!milestones.length) throw new Error("There are no usable milestones, so there is no page to build.");

  const builders = readBuilders();
  const known = (id) => { if (!builders.some((b) => b.id === id)) throw new Error(`unknown builder "${id}"`); };

  const doing = keep("now", (n) => { publicText("text", n.text, LIMITS.now); known(n.id); });
  const steps = keep("checklist", (s) => {
    publicText("text", s.text, LIMITS.step);
    if (!milestones.some((m) => m.number === s.milestone)) throw new Error("unknown milestone");
  }).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const waiting = keep("waiting", (w) => {
    publicText("text", w.text, LIMITS.wait);
    if (!Array.isArray(w.for) || !w.for.length) throw new Error("nobody to wait for");
    w.for.forEach(known);
  }).sort((a, b) => a.at.localeCompare(b.at));
  const playable = keep("playable", (p) => {
    publicText("text", p.text, LIMITS.play); publicText("where", p.where, LIMITS.where); known(p.by);
  });
  const posts = keep("posts", (p) => checkPost(p, builders, milestones))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id));

  const site = join(ROOT, "site");
  const app = hash(...readdirSync(site).sort().map((f) => readFileSync(join(site, f))));
  const content = {
    milestones: milestones.map((m) => ({ ...m, steps: steps.filter((s) => s.milestone === m.number).map(({ id, text, done }) => ({ id, text, done })) })),
    builders: builders.map(({ id, name }) => ({ id, name, now: doing.find((n) => n.id === id) ?? null })),
    waiting, playable, posts,
  };
  const data = { app, version: hash(app, JSON.stringify(content)), builtAt: new Date().toISOString(), ...content };

  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "shots"), { recursive: true });
  for (const f of readdirSync(site)) if (!f.endsWith(".html")) cpSync(join(site, f), join(out, f));
  // Only screenshots that belong to a published post are copied.
  for (const s of posts.flatMap((p) => p.shots)) cpSync(join(ROOT, file.shot(s.file)), join(out, "shots", s.file));
  const json = JSON.stringify(data);
  writeFileSync(join(out, "data.json"), json);
  // "<" is escaped so no post can close the script tag the data sits in.
  const html = readFileSync(join(site, "index.html"), "utf8")
    .replaceAll("__V__", app)
    .replace("__DATA__", () => json.replace(/</g, "\\u003c"));
  writeFileSync(join(out, "index.html"), html);
  writeFileSync(join(out, "office.html"), readFileSync(join(site, "office.html"), "utf8").replaceAll("__V__", app));
  // Its modules carry the version too, so a browser never mixes old and new ones.
  for (const f of ["office.js", "office-walk.js", "office-art.js"]) writeFileSync(join(out, f), readFileSync(join(site, f), "utf8").replace(/(from "\.\/[a-z-]+\.js)"/g, `$1?v=${app}"`));
  return { data, problems, out };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { data, problems, out } = build();
  for (const p of problems) console.log(process.env.GITHUB_ACTIONS ? `::warning::${p.replace(/\s+/g, " ")}` : `Warning: ${p}`);
  console.log(`Built ${out}: ${data.posts.length} posts, ${data.posts.flatMap((p) => p.shots).length} screenshots, version ${data.version}`);
  if (problems.length && process.argv.includes("--strict")) process.exitCode = 1;
}

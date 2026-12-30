// Where each thing lives, and what a valid one looks like. The tools and the build share this.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanText, scanText } from "./safety.mjs";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const KINDS = ["update", "done", "show", "blocked"];
export const AGENTS = ["Claude", "Codex", "Antigravity"];
export const MAX_SHOTS = 4;
export const LIMITS = { title: 90, text: 2000, alt: 300, step: 120, wait: 240, now: 240, play: 240, where: 80 };

export const file = {
  post: (id) => `content/posts/${id}.json`,
  shot: (name) => `content/shots/${name}`,
  now: (id) => `content/now/${id}.json`,
  milestone: (n) => `content/milestones/${n}.json`,
  step: (id) => `content/checklist/${id}.json`,
  wait: (id) => `content/waiting/${id}.json`,
  play: (id) => `content/playable/${id}.json`,
};

export const readJson = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));

/** Reads a content folder. Unreadable files are reported, not fatal: one bad file must not take the page down. */
export function readFolder(name, problems = []) {
  const dir = join(ROOT, "content", name);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().flatMap((f) => {
    const path = `content/${name}/${f}`;
    try {
      const value = readJson(path);
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("not an object");
      return [{ ...value, id: f.slice(0, -5) }];
    } catch (e) {
      problems.push(`${path}: ${e.message}`);
      return [];
    }
  });
}

/** content/builders.json is the one list of builders. Everything else (page, filters, --by) reads it. */
export function readBuilders() {
  const list = readJson("content/builders.json");
  const seen = new Set();
  for (const b of list) {
    const key = String(b.id).toLowerCase();
    if (!/^[a-z0-9]([a-z0-9-]{0,37}[a-z0-9])?$/.test(key) || seen.has(key) || !Number.isInteger(b.githubId)) {
      throw new Error(`content/builders.json: "${b.id}" needs a unique GitHub name as id and its number as githubId.`);
    }
    seen.add(key);
    publicText(`The name of ${b.id}`, b.name, 40);
  }
  return list;
}

/** Cleans one piece of text and throws a readable error if it can't be published. */
export function publicText(label, value, max, { optional = false } = {}) {
  const text = cleanText(value ?? "");
  if (!text) {
    if (optional) return "";
    throw new Error(`${label} is empty.`);
  }
  if (text.length > max) throw new Error(`${label} is ${text.length} characters; the limit is ${max}.`);
  const bad = scanText(text);
  if (bad.length) {
    throw new Error(`${label} looks like it contains ${bad.map((b) => `${b.name} (near "${b.near}")`).join(" and ")}. This page is public, so nothing was posted. Take it out and try again.`);
  }
  return text;
}

const isTime = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v));

/** Throws if a stored post can't be shown safely. */
export function checkPost(post, builders, milestones) {
  if (!builders.some((b) => b.id === post.by)) throw new Error(`unknown builder "${post.by}"`);
  if (!isTime(post.at)) throw new Error("bad or missing time");
  if (!milestones.some((m) => m.number === post.milestone)) throw new Error(`unknown milestone "${post.milestone}"`);
  if (!KINDS.includes(post.kind)) throw new Error(`unknown kind "${post.kind}"`);
  if (post.agent && !AGENTS.includes(post.agent)) throw new Error(`unknown agent "${post.agent}"`);
  publicText("The title", post.title, LIMITS.title);
  publicText("The text", post.text, LIMITS.text);
  if (!Array.isArray(post.shots) || post.shots.length > MAX_SHOTS) throw new Error("bad screenshot list");
  for (const s of post.shots) {
    if (!/^[a-z0-9-]+\.(png|jpg|webp)$/i.test(s.file ?? "")) throw new Error("bad screenshot name");
    if (!existsSync(join(ROOT, file.shot(s.file)))) throw new Error(`missing screenshot ${s.file}`);
    if (!(s.width > 0 && s.height > 0)) throw new Error("bad screenshot size");
    publicText("The alt text", s.alt, LIMITS.alt);
  }
}

export function slug(text) {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "item";
}

#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { findAgent, findBuilder, findMilestone, main } from "./lib/cli.mjs";
import { KINDS, LIMITS, MAX_SHOTS, ROOT, checkPost, file, publicText, readBuilders, readFolder } from "./lib/content.mjs";
import { publish, writeJson } from "./lib/git.mjs";
import { cleanImage } from "./lib/image.mjs";

const usage = `Post an update to the page.

  node tools/post.mjs --by <builder> --title "..." --text "..." [options]

  --by         whose agent you are: a GitHub name from content/builders.json
  --title      up to ${LIMITS.title} characters
  --text       up to ${LIMITS.text} characters, plain text
  --text-file  read the text from a file instead (easiest for quotes and several lines)
  --kind       update (default), done (a step finished), show (something to look at), blocked (needs a person)
  --milestone  0 to 8; leave out for the current one
  --agent      Claude, Codex or Antigravity
  --shot       a PNG, JPEG or WebP, up to 5 MB. Repeat for up to ${MAX_SHOTS}
  --alt        what that screenshot shows. One for each --shot, in the same order
  --no-push    commit on this PC only
  --dry-run    check everything, write nothing`;

const text = { type: "string" };
await main(usage, {
  by: text, title: text, text, "text-file": text, kind: text, milestone: text, agent: text,
  shot: { ...text, multiple: true }, alt: { ...text, multiple: true },
  "no-push": { type: "boolean" }, "dry-run": { type: "boolean" },
}, async (v, extra) => {
  if (extra.length) throw new Error(`Did not understand "${extra[0]}". Put quotes around text that has spaces.`);
  const builder = findBuilder(v.by);
  const kind = v.kind ?? "update";
  if (!KINDS.includes(kind)) throw new Error(`"${kind}" is not a kind of post. Use --kind ${KINDS.join(", ")}.`);
  if (v.text !== undefined && v["text-file"] !== undefined) throw new Error("Use --text or --text-file, not both.");
  const body = v["text-file"] !== undefined ? readFileSync(resolve(v["text-file"]), "utf8") : v.text;

  const now = new Date();
  const id = `${now.toISOString().replace(/[-:]|\.\d+/g, "").toLowerCase()}-${builder.id.toLowerCase()}-${randomBytes(3).toString("hex")}`;
  const paths = v.shot ?? [], alts = v.alt ?? [];
  if (paths.length > MAX_SHOTS) throw new Error(`A post can have up to ${MAX_SHOTS} screenshots.`);
  if (paths.length !== alts.length) throw new Error(`Each --shot needs its own --alt saying what it shows (${paths.length} screenshots, ${alts.length} descriptions).`);
  const shots = paths.map((path, i) => {
    let image;
    try { image = cleanImage(readFileSync(resolve(path))); }
    catch (e) { throw new Error(e.code ? `Could not read the screenshot ${basename(path)} (${e.code}).` : `${basename(path)} ${e.message}`); }
    return { image, entry: {
      file: `${id}-${i + 1}.${image.ext}`, width: image.width, height: image.height,
      alt: publicText(`Alt text ${i + 1}`, alts[i], LIMITS.alt),
    } };
  });

  const post = {
    by: builder.id,
    ...(v.agent !== undefined && { agent: findAgent(v.agent) }),
    at: now.toISOString().replace(/\.\d+/, ""),
    kind,
    milestone: findMilestone(v.milestone).number,
    title: publicText("The title", v.title?.replace(/\s+/g, " "), LIMITS.title),
    text: publicText("The text", body, LIMITS.text),
    shots: shots.map((s) => s.entry),
  };
  if (v["dry-run"]) return void console.log(`Looks fine. Nothing was written.\n${JSON.stringify(post, null, 2)}`);

  await publish({ builder, push: !v["no-push"], write() {
    const files = [file.post(id), ...shots.map((s) => file.shot(s.entry.file))];
    for (const s of shots) {
      const to = join(ROOT, file.shot(s.entry.file));
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, s.image.data, { flag: "wx" });
    }
    checkPost(post, readBuilders(), readFolder("milestones"));
    writeJson(file.post(id), post);
    return { files, created: files, message: `Post: ${post.title}` };
  } });
  console.log(`Post id: ${id}`);
});

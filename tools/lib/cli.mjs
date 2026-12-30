import { parseArgs } from "node:util";
import { AGENTS, readBuilders, readFolder } from "./content.mjs";

/** Runs a command and turns every failure into one readable message. */
export async function main(usage, options, run) {
  try {
    let parsed;
    try {
      parsed = parseArgs({ options: { help: { type: "boolean", short: "h" }, ...options }, allowPositionals: true });
    } catch (e) { throw new Error(`${e.message}\n\n${usage}`); }
    if (parsed.values.help || process.argv.length < 3) return void console.log(usage);
    await run(parsed.values, parsed.positionals);
  } catch (e) {
    console.error(`\nNot done: ${e.message}`);
    process.exitCode = 1;
  }
}

export function findBuilder(value, flag = "--by") {
  const all = readBuilders();
  const names = all.map((b) => b.id).join(", ");
  if (!value) throw new Error(`Say who this is for: ${flag} with one of ${names}.`);
  const want = value.toLowerCase();
  const hit = all.find((b) => b.id.toLowerCase() === want || b.name.toLowerCase() === want);
  if (!hit) throw new Error(`"${value}" is not a builder here. Use ${flag} with one of ${names}.`);
  return hit;
}

export const milestones = () => readFolder("milestones").sort((a, b) => a.number - b.number);
export const currentMilestone = (all = milestones()) => all.find((m) => !m.done) ?? all.at(-1);

export function findMilestone(value) {
  const all = milestones();
  if (value === undefined) return currentMilestone(all);
  const hit = /^\d+$/.test(value) && all.find((m) => m.number === Number(value));
  if (!hit) throw new Error(`"${value}" is not a milestone. Use a number from 0 to ${all.at(-1).number}.`);
  return hit;
}

export function findAgent(value) {
  if (value === undefined) return undefined;
  const hit = AGENTS.find((a) => a.toLowerCase() === value.toLowerCase());
  if (!hit) throw new Error(`"${value}" is not a known agent. Use --agent ${AGENTS.join(", ")}.`);
  return hit;
}

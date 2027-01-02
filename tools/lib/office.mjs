// What a desk in the office may say, and how Claude Code chats on this PC become desks.
// Only fixed names, a state and a cleaned step title ever leave the PC. Chat text is never read into a report.
import { closeSync, constants, existsSync, fstatSync, openSync, readFileSync, readdirSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { publicText } from "./content.mjs";

export const STATES = ["working", "background", "waiting", "finished", "idle", "closed"];
export const MAX = { desks: 24, name: 24, job: 60, text: 90, steps: 12 };

/* ---------- step titles ---------- */

// A step title is shown as written only if every word in it is on this list. Add plain game and work words
// here, never people's names, other games or programs, or anything about security.
const WORDS = new Set(`
a about after again against ahead all an and any anything are around as at back be before best better between big both but by each every everything
few final finished first for free fresh from full good had half has hard harder have how if in into is it its know last later less longer many more most
my near needed new newer newest next nicer no not nothing now of off old on once one only or other our out over own quick ready real same second short
side small smaller so some something still than that the their them then there these they thing things third this three through tiny to today together too
twice two up very was way what what's when where which while whole why wide with without you your five four six seven eight nine ten plain safe steady
add adjust agree answer ask balance bring build building built change changed changes check checked checking checks choose claim claims clean clear close
closer collect combine combined compare compile confirm connect copy correct count cover cut decide describe design draft draw drop edit explain feel
fight fighting find finish fit fix fixed fixes fixing get give go grow hand help hold improve join keep learn let light list load look lower make
making mark match measure merge merged merges merging mix move name open order paint pass pick place plan play played playing plays playtest post prepare
prove pull push pushed put raise reach read rebuild record recheck redo refresh reopen repair repeat replace reply report reports rerun research rest
restart result results review rewrite round run running save say score see send set setup share shape show simplify sort speed split start
step steps stop study sum summary sync switch take tell test tested testing tests tidy tighten tougher trace try tune turn unlock update updates use wait walk
wire work working works write writing written
animation animations area areas art branch branches bug bugs button buttons camera card cards chat chats code color colors commit
commits copies data desk desks dev doc docs document draft drafts effect effects error errors file files folder game games gap gaps guide idea ideas icon icons
image issue issues job layout level levels line lines lists look looks main map maps menu menus message messages minute minutes mistake mistakes model models
music note notes number numbers office page pages part parts pc phone phones picture pictures piece pieces pose poses problem problems prompt prompts replies
request requests scene script scripts screen screens screenshot screenshots shadow sign signs size sizes sound sounds studio style table team text texts
texture thread time times tool tools unit version versions view wall walls window windows words worktree
abilities ability arena armor arrow attack attacks aura auras axe bait barkback bed bell block book books boot boots boss bosses bow cloak
camp candle candles castle cave chest chests city class classes club coin coins combat crown crypt damage dodge dodges door doors dragon drops dungeon dungeons
dust enemies enemy epic face feather finders fire fish flag fog forest gear gem gems ghost giant glow glows goblin gold grab guard hammer hat hats heal health
helm hero heroes heroic hit hits horn hunter hushmoor ice inventory item items keepers key king lake lamp land landmarks legendary librarian library loot mage magic
marsh mob mobs mom monster monsters moon mount mounts mythic paladin pet pets player players podling podlings poison potion potions priest puffcaps quest quests queen
raid rare reward rewards river road robe rogue room rooms sack scenery set sets shield shop shops skill skills skull slime slimes snatchling snatchlings spell spells staff
star stars statue statues stone stones story sword swords throne tier tiers town towns tree trees tower towers trader vale villager villagers warrior warriors water
weapon weapons wind wing wings wolf wolves woods world zone zones npc npcs boat shore market tavern bridge swamp village gate
practice runaway recommended kill kills extra slow fast heavy night funny fun fair likely late latest class per real breaks broken blank tiny covered
happened exist sense same exact match matches pass fail batch favorite favorites permanent classes hunt walks runs replies plans pages task tasks
talk spot spots path paths improvement improvements view 3d harder nicer stuck loop card bag effect spacing speed wider taller brighter darker louder
people places home sky sun rain snow grass hill cliff cabin farm well stairs roof floor banner lantern torch fountain ruin ruins temple graveyard harbor
emote emotes outfit outfits hair cape capes gloves ring rings necklace belt pants shirt mask trail sparkle sparkles sparks rarity roll rolls odds price prices
bar bars counter timer score scores tutorial tips tooltip tooltips title titles badge badges leaderboard party mail auction bank vendor craft crafting cooking fishing mining
swing swings jump jumps roll block blocks combo cooldown cooldowns stun slam wave waves phase phases enrage minion minions bosses' loading lag smooth
fall counts turns closed props worn news shows left follow rejoining come normal unchanged workspace saw went who sent yes joined makes missing ones leftover
found showed saved leave stack moves return box shared stand press far away catch her his him ways red blue green aside hidden end bite down asked professional tricks brief ours openings
buy clashes description overlapping leftovers rule baseline accepted clears uses draws interrupt limit ok pair wants looping wrong confusing don't dizzy i measurements
clearly going moving changing desktop repaired they're used standing tries goal overlap values done quiet monitor jobs sheet beg begging thief interrupted since keeping current rebuilt weak flat
slippery mode fails updating findings marks early taps warning climbing boosts ordinary break returns widen handoff settings gamepad controller controls keyboard mouse touch support friendlier
soup leftover welcome intro logo particles lighting animate animated rig texture textures mesh meshes sleeve sleeves collar chestplate legs feet head heads arms
rabbit miguel dabberdoug fights github include modern specific art everyone between outside inside
`.trim().split(/\s+/));
WORDS.delete("key"); // "key" could hint at the other kind of key

// Otherwise the first work word picks a general line, which says nothing about what was hidden.
const GENERAL = [
  ["Playing the game to test it", "play plays playing playtest playtests"],
  ["Running checks", "test tests testing rerun run check checks confirm compare measure prove"],
  ["Fixing something", "fix fixes fixing repair tighten tune adjust"],
  ["Building something new", "build make add create design draw write rewrite draft put set rebuild"],
  ["Reading and planning", "read look review find research study learn plan see trace pick decide"],
  ["Wrapping up finished work", "merge push commit save send report post share combine tell update close finish sync bring"],
  ["Waiting for a turn", "wait hold"],
].map(([line, words]) => [line, new Set(words.split(" "))]);
export const UNKNOWN = "No step shared";
export const RUNNING = "A command is still running";

export const HIDDEN = "A step kept private";

export function publicStep(title) {
  const text = String(title ?? "").normalize("NFKC").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  if (!text) return UNKNOWN;
  const tokens = text.toLowerCase().match(/[\p{L}\p{N}_']+/gu) ?? [];
  const known = (w) => /^\d{1,3}$/.test(w) || WORDS.has(w) || WORDS.has(w.replace(/'s$|'$/, "")) ;
  if (tokens.length && text.length <= MAX.text && /^[\p{L}\p{N} #,.:;!?'&()+-]+$/u.test(text) && tokens.every(known) && !/\d[\s().-]*\d[\s().-]*\d[\s().-]*\d/.test(text)) {
    return text[0].toUpperCase() + text.slice(1);
  }
  // The opening part can often stand alone: "Build the new hat, as <someone> asked" becomes "Build the new hat".
  const opening = text.split(/\s*[,:;(]\s*|\.\s+/)[0];
  if (opening !== text && opening.split(" ").length > 1) { const safe = publicStep(opening); if (safe.toLowerCase() === opening.toLowerCase()) return safe; }
  for (const w of tokens) for (const [line, words] of GENERAL) if (words.has(w)) return line;
  return UNKNOWN;
}

/* ---------- Claude Code chats on this PC ---------- */

export const claudeHome = () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };

/** Open chats, newest first. Reads only Claude Code's small status files. */
export function openChats(home = claudeHome(), isAlive = alive) {
  const dir = join(home, "sessions");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)).flatMap((f) => {
    try {
      const s = JSON.parse(readFileSync(join(dir, f), "utf8"));
      if (!s.sessionId || !isAlive(s.pid)) return [];
      return [{ id: s.hostSessionId || s.sessionId, session: s.sessionId, title: s.name || "(no title)", folder: s.cwd ?? "", status: s.status ?? "", since: s.statusUpdatedAt ?? s.updatedAt ?? 0, asked: s.promptedAt ?? 0 }];
    } catch { return []; } // half-written: next look gets it
  }).sort((a, b) => b.since - a.since);
}

/**
 * Is a background command still alive? Its shell, and everything it started, keeps the command's output file open
 * until the last of them has ended, however it ended. Asking Windows for the file with no sharing is refused while
 * anyone holds it. If it opens, nobody does, and it is closed again at once. Process lists can't answer this: Git Bash
 * loses the link between a command and the chat that started it, and chats keep spare shells that do nothing.
 * Other systems have no such refusal, so there a command is never claimed to be running.
 */
export function held(path) {
  if (process.platform !== "win32") return false;
  try { closeSync(openSync(path, constants.O_RDONLY | 0x10000000)); return false; } catch (e) { return e.code === "EBUSY"; }
}

// What it is doing this minute, told only from the kind of tool it uses, never from what it typed there.
const DOING = [
  [/roblox|studio/i, "Working in Roblox Studio"], [/^(Edit|Write|NotebookEdit)$/, "Editing files"], [/^(Read|Grep|Glob)$/, "Reading files"],
  [/^(Bash|PowerShell)$|terminal/, "Running a command"], [/browser|chrome/i, "Looking at a web page"], [/^Web(Search|Fetch)$/, "Looking something up"],
  [/^(Agent|Task|Workflow)$/, "Working with a helper"], [/^SendMessage$|send_message$/, "Messaging another agent"], [/image|generate/i, "Making a picture"],
];
const STEP = { completed: "done", in_progress: "now", pending: "next" };
/** The step list as the public may see it. */
const publicSteps = (items) => items.filter((i) => !i.old && STEP[i.status]).slice(0, MAX.steps).map((i) => { const text = publicStep(i.content); return { text: text === UNKNOWN ? HIDDEN : text, state: STEP[i.status] }; });

const FIRST_LOOK = 24 * 1024 * 1024; // logs can pass 100 MB, so start near the end and then read only what is new
const ONE_LOOK = 32 * 1024 * 1024;

/** Follows one chat's log for its step list and for a question to its person. Keeps nothing else. */
export class Steps {
  constructor(path) { Object.assign(this, { path, at: null, items: [], step: null, stepAt: 0, asks: false, finished: false, asked: 0, last: [], doing: null, labels: new Map(), runs: new Map() }); }

  read() {
    const fd = openSync(this.path, "r");
    try {
      const size = fstatSync(fd).size;
      let skip = false;
      if (this.at === null) { this.at = Math.max(0, size - FIRST_LOOK); skip = this.at > 0; }
      if (size < this.at) this.at = 0;
      if (size - this.at > ONE_LOOK) { this.at = size - FIRST_LOOK; skip = true; }
      const buf = Buffer.alloc(size - this.at);
      const got = readSync(fd, buf, 0, buf.length, this.at);
      const end = buf.lastIndexOf(10, got - 1) + 1; // leave a half-written last line for the next look
      let from = skip ? buf.indexOf(10) + 1 : 0;
      while (from < end) {
        const stop = buf.indexOf(10, from);
        const line = buf.subarray(from, stop);
        if (MARKS.some((m) => line.includes(m))) { try { this.take(JSON.parse(line)); } catch { /* not a line we know */ } }
        from = stop + 1;
      }
      this.at += end;
    } finally { closeSync(fd); }
    return this;
  }

  take(o) {
    if (o.isSidechain || (o.type !== "user" && o.type !== "assistant")) return;
    const t = Date.parse(o.timestamp) || 0, content = o.message?.content;
    const parts = typeof content === "string" ? [{ type: "text" }] : Array.isArray(content) ? content : [];
    if (o.type === "user") {
      // A command sent to the background: remember its output file and the agent's own short label for it.
      const run = o.toolUseResult, from = parts.find((p) => p.type === "tool_result")?.tool_use_id;
      if (run?.backgroundTaskId && run.backgroundOutputPath) this.runs.set(run.backgroundTaskId, { path: run.backgroundOutputPath, label: this.labels.get(from) ?? "", at: t });
      this.labels.delete(from);
      if (!o.isMeta && parts.some((p) => p.type === "text")) { this.asks = this.finished = false; this.asked = t; this.doing = null; }
      return;
    }
    for (const { type, id, name = "", input = {} } of parts) {
      if (type !== "tool_use") continue;
      if (input.description && /^(Bash|PowerShell)$/.test(name)) this.labels.set(id, input.description);
      this.doing = DOING.find(([re]) => re.test(name))?.[1] ?? this.doing;
      if (/(^|__)update_plan$/.test(name)) this.plan(input);
      else if (name === "TodoWrite" && Array.isArray(input.todos)) this.items = input.todos.map((i) => ({ ...i }));
      else if (name === "TaskCreate") {
        if (this.items.length && this.items.every((i) => i.status === "completed")) this.items.forEach((i) => { i.old = true; });
        this.items.push({ content: input.subject, status: "pending" });
      } else if (name === "TaskUpdate") { const i = this.items[Number(input.taskId) - 1]; if (i && input.status) i.status = input.status; }
      else if (/(^|__)wrap_up$/.test(name)) { this.asks = Boolean(input.ask || input.blocked); this.finished = true;
        // Wrapping up completes the step in hand. Steps never started stay open, and the job doesn't count as finished.
        if (this.items.length) this.last = this.items.filter((i) => !i.old).map((i) => ({ ...i, held: i.status === "in_progress", status: i.status === "in_progress" ? "completed" : i.status }));
        this.items = [];
      }
      else continue;
      const step = this.items.find((i) => i.status === "in_progress")?.content ?? null;
      if (step !== this.step) { this.step = step; this.stepAt = t; }
    }
  }

  /** The list to show once the turn is over, and whether everything on it is done. */
  rest() { const open = this.items.filter((i) => !i.old); return open.length ? open : this.last; }
  get complete() { const list = this.rest(); return list.length ? list.every((i) => i.status === "completed") : this.finished; }

  /** Background commands that are alive now. One that has ended never comes back, so it is forgotten. */
  running(isHeld) {
    for (const [id, run] of this.runs) if (!isHeld(run.path)) this.runs.delete(id);
    return [...this.runs.values()];
  }

  plan({ items, advance, done, start }) {
    if (Array.isArray(items)) { this.items = items.map((i) => ({ ...i })); return; }
    const set = (i, status) => { if (i) i.status = status; };
    if (advance) { set(this.items.find((i) => i.status === "in_progress"), "completed"); set(this.items.find((i) => i.status === "pending"), "in_progress"); }
    for (const n of done ?? []) set(this.items[n - 1], "completed");
    if (start) set(this.items[start - 1], "in_progress");
  }
}
const MARKS = ['"type":"user"', '"tool_use"'].map((s) => Buffer.from(s));

const same = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/** The chat a desk belongs to: the one it was set up with, or the newest one in its folder. */
export const chatFor = (desk, chats, taken = new Set()) => desk.folder
  ? chats.find((c) => c.folder && same(c.folder, desk.folder) && !taken.has(c.id))
  : chats.find((c) => c.id === desk.chat || c.session === desk.chat);

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+/, "");

/** Remembers each chat between looks, so a look costs almost nothing. */
export class Office {
  constructor({ home = claudeHome(), isAlive, isHeld = held } = {}) { Object.assign(this, { home, isAlive, isHeld, logs: new Map(), closed: new Map() }); }

  log(session) {
    if (!this.logs.has(session)) {
      const root = join(this.home, "projects");
      const path = existsSync(root) && readdirSync(root).map((d) => join(root, d, `${session}.jsonl`)).find((p) => existsSync(p));
      if (!path) return null;
      this.logs.set(session, new Steps(path));
    }
    try { return this.logs.get(session).read(); } catch { return null; }
  }

  desk(desk, chats, taken, now) {
    const base = { name: desk.name, job: desk.job ?? "" };
    if (desk.by === "hand") return { ...base, state: desk.state, text: desk.text, since: desk.since, seen: desk.seen };
    const chat = chatFor(desk, chats, taken);
    if (!chat) {
      if (!this.closed.has(desk.name)) this.closed.set(desk.name, null);
      const since = this.closed.get(desk.name);
      return { ...base, state: "closed", text: "This chat isn't open", ...(since && { since }) };
    }
    taken.add(chat.id);
    this.closed.set(desk.name, iso(now)); // the last time it was seen open
    const log = this.log(chat.session), since = iso(chat.since || now);
    if (/wait|input|permission/i.test(chat.status)) return { ...base, state: "waiting", text: "Needs its person to answer", since };
    if (chat.status === "busy") {
      // A step left over from before the latest request isn't what it's doing now.
      const step = log?.step && log.stepAt >= log.asked ? log.step : null;
      return { ...base, state: "working", text: publicStep(step), since: step ? iso(Math.max(log.stepAt, chat.since)) : since, steps: step ? publicSteps(log.items) : [], doing: log?.doing };
    }
    if (chat.status !== "idle") return { ...base, state: "closed", text: "Can't tell what it's doing" };
    const runs = log?.running(this.isHeld) ?? [], more = runs.length && { doing: RUNNING };
    if (log?.asks && log.asked >= chat.asked - 60_000) return { ...base, state: "waiting", text: "Has a question for its person", since, steps: publicSteps(log.rest()), ...more };
    if (runs.length) {
      const run = runs.at(-1), label = publicStep(run.label);
      // The command is why the turn's last step isn't over yet, whatever the wrap-up ticked off.
      const steps = log.rest().map((i) => i.held ? { ...i, status: "in_progress" } : i);
      return { ...base, state: "background", text: label === UNKNOWN ? RUNNING : label, since: iso(run.at || chat.since || now), steps: publicSteps(steps) };
    }
    if (log?.complete) return { ...base, state: "finished", text: log.rest().length ? "All its steps are done" : "Finished its last job", since, steps: publicSteps(log.rest()) };
    return { ...base, state: "idle", text: log?.rest().length ? "Stopped with steps left" : "Nothing to do right now", since, steps: log ? publicSteps(log.rest()) : [] };
  }

  report(config, now = Date.now()) {
    const chats = openChats(this.home, this.isAlive), taken = new Set();
    return checkReport({ v: 1, by: config.by, at: iso(now), desks: config.desks.map((d) => this.desk(d, chats, taken, now)) });
  }
}

/** The last gate before anything is published: known fields only, and every line through the public-text check. */
export function checkReport({ by, at, desks }) {
  if (desks.length > MAX.desks) throw new Error(`An office holds ${MAX.desks} desks per person.`);
  return {
    v: 1, by, at,
    desks: desks.map((d) => {
      if (!STATES.includes(d.state)) throw new Error(`"${d.state}" is not a state. Use ${STATES.slice(0, -1).join(", ")}.`);
      return {
        name: publicText("The desk's name", d.name, MAX.name), job: publicText("The job", d.job, MAX.job, { optional: true }),
        state: d.state, text: publicText("The line", d.text, MAX.text),
        ...(d.since && { since: d.since }), ...(d.seen && { seen: d.seen }),
        ...(d.doing && { doing: publicText("What it's doing", d.doing, MAX.text) }),
        ...(d.steps?.length && { steps: d.steps.slice(0, MAX.steps).map((s) => {
          if (!["done", "now", "next"].includes(s.state)) throw new Error("A step is done, now or next.");
          return { text: publicText("A step", s.text, MAX.text), state: s.state };
        }) }),
      };
    }),
  };
}

// What the office believes, kept apart from how it is drawn so it can be tested.
const MIN = 60_000;
export const QUIET = 12 * MIN;      // the reporter speaks at least every 4 minutes, so this is several missed turns
export const HAND_QUIET = 45 * MIN; // desks updated by hand speak less often
const STATES = ["working", "background", "waiting", "finished", "idle", "closed"];

const words = (v, max) => typeof v === "string" ? v.slice(0, max) : "";
const time = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null;

/** A report read from a builder's branch, trimmed to what the page knows, or null if it isn't one. */
export function readReport(raw, by) {
  if (!raw || raw.v !== 1 || raw.by !== by || !time(raw.at) || !Array.isArray(raw.desks)) return null;
  return {
    by, at: raw.at,
    desks: raw.desks.slice(0, 24).filter((d) => d && words(d.name, 24) && STATES.includes(d.state)).map((d) => ({
      name: words(d.name, 24), job: words(d.job, 60), state: d.state, text: words(d.text, 90), since: time(d.since), seen: time(d.seen), doing: words(d.doing, 90),
      steps: (Array.isArray(d.steps) ? d.steps : []).slice(0, 12).filter((s) => s && words(s.text, 90) && ["done", "now", "next"].includes(s.state)).map((s) => ({ text: words(s.text, 90), state: s.state })),
    })),
  };
}

/** What to show for a desk now. Old news is never shown as activity. */
export function deskNow(desk, report, now = Date.now()) {
  const seen = desk.seen ?? report.at;
  const quiet = now - Date.parse(seen) > (desk.seen ? HAND_QUIET : QUIET);
  // With no step to name, the kind of work it is doing says more.
  const told = desk.state === "working" && desk.text === "No step shared" && desk.doing ? { text: desk.doing, doing: "" } : {};
  return { ...desk, ...told, seen, look: quiet ? "quiet" : desk.state };
}

/** Newer wins: a slow cache may hand back an older copy. */
export const newer = (a, b) => !a || (b && Date.parse(b.at) > Date.parse(a.at)) ? b ?? a : a;

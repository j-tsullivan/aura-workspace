// Everything in this repo is public. These checks catch the common slips; they
// cannot tell that a sentence is private, so agents still have to read what they post.

const RULES = [
  ["an email address", /[a-z0-9._%+'-]+\s?@\s?[a-z0-9-]+(\.[a-z0-9-]+)+/i],
  ["a local file path", /(^|[^a-z0-9])[a-z]:[\\/]/i],
  ["a local file path", /(^|[^a-z0-9])(\/(mnt\/)?[a-z])?\/(users|home)\/[^\s/]/i],
  ["a local file path", /\\users\\|\\\\[a-z0-9._-]+\\|file:\/\/|%(userprofile|appdata|localappdata|homepath|username)%|\$env:/i],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ["a Roblox login cookie", /\.ROBLOSECURITY|_\|WARNING:-DO-NOT-SHARE/i],
  ["a webhook address", /(discord(app)?\.com\/api\/webhooks|hooks\.slack\.com)\//i],
  ["a token or key", /\b(gh[pousr]_|github_pat_|glpat-|sk-|sk_|pk_|rk_|xox[a-z]-|npm_|hf_|AKIA|ASIA|AIza|ya29\.)[A-Za-z0-9_-]{8,}/],
  ["a token or key", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+/],
  ["a token or key", /\bbearer\s+[A-Za-z0-9._~+/-]{12,}/i],
  ["a password or secret", /\b(password|passwd|pwd|secret|api[_ -]?key|access[_ -]?key|token)\s*[:=]\s*\S{4,}/i],
  ["a long ID or phone number", /\d{9,}|\+\d[\d ().-]{8,}\d/],
];

/** Returns a list of { name, near }, or an empty list. */
export function scanText(value) {
  // Look past tricks and accidents such as full-width or zero-width characters.
  const text = String(value).normalize("NFKC").replace(/\p{Cf}/gu, "");
  const found = new Map();
  const add = (name, hit) => { if (!found.has(name)) found.set(name, hit.trim().slice(0, 12)); };
  for (const [name, re] of RULES) { const m = re.exec(text); if (m) add(name, m[0]); }
  // Long unbroken strings mixing letters and digits are nearly always keys or hashes.
  for (const word of text.match(/[A-Za-z0-9_+=-]{24,}/g) ?? []) {
    if (/\d/.test(word) && /[A-Za-z]/.test(word)) add("a token or key", word);
  }
  return [...found].map(([name, near]) => ({ name, near }));
}

/** Tidies text without changing its meaning: line endings, control and direction-override characters. */
export function cleanText(value) {
  return String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

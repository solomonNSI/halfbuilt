/** Words that are never a useful tag or twin signal. */
const STOP = new Set([
  "the", "and", "for", "with", "you", "your", "our", "this", "that", "from", "into", "onto",
  "are", "was", "were", "been", "being", "have", "has", "had", "not", "but", "its", "it's",
  "their", "they", "them", "can", "will", "just", "about", "more", "than", "then", "also",
  "via", "per", "out", "all", "any", "some", "how", "what", "when", "where", "why", "who",
  "get", "got", "use", "using", "used", "build", "built", "building", "make", "made", "new",
  "does", "did", "works", "work", "working", "across", "still", "only", "half", "done",
  "later", "without", "there", "here", "them", "people", "same", "side", "local", "status",
  "simple", "readme", "getting", "started", "introduction", "overview", "install",
  "installation", "usage", "license", "contributing", "setup", "development", "example",
  "examples", "template", "default", "todo", "notes", "features", "feature", "guide",
  "docs", "documentation", "hello", "world", "learn", "more", "deploy", "deployment",
  "available", "scripts", "first", "run", "open", "page", "file", "files", "click", "see",
  "result", "start", "editing", "project", "projects", "app", "apps", "application",
  "applications", "code", "github", "http", "https", "www", "com", "org", "html", "npm",
  "yarn", "pnpm", "bun", "bash", "sh",
]);

/** Too broad to explain why two repos are twins. */
export const GENERIC_TWIN = new Set([
  "ai", "llm", "llms", "agent", "agents", "nextjs", "next", "react", "saas", "app", "apps",
  "web", "webapp", "application", "applications", "tool", "tools", "platform", "software",
  "project", "projects", "code", "github", "api", "apis", "javascript", "typescript",
  "python", "node", "nodejs", "frontend", "backend", "fullstack",
]);

/** Skipped as tags unless the title or a topic makes them the point of the repo. */
export const GENERIC_TAG = new Set([
  "ai", "llm", "llms", "agent", "agents", "nextjs", "next", "react", "saas", "app", "apps",
  "web", "application", "applications", "tool", "tools", "platform",
]);

const TEMPLATE_HEADINGS = new Set([
  "getting started",
  "learn more",
  "deploy on vercel",
  "available scripts",
  "expanding the eslint configuration",
  "react compiler",
  "eslint",
  "react + vite",
  "vite + react",
  "vue + vite",
  "svelte + vite",
  "react + typescript + vite",
  "react + typescript + vite + swc",
  "create next app",
  "deployment",
  "ejecting",
  "what's included",
]);

const SECRET =
  /(?:sk-[A-Za-z0-9_-]{10,}|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----)/g;

const URL_RE = /\bhttps?:\/\/\S+/gi;

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((token) => token.length >= 3 && !STOP.has(token));
}

export function limitWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return words.slice(0, maxWords).join(" ");
}

export function clip(text: string, max: number): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (trimmed.length <= max) return trimmed;
  const cut = trimmed.slice(0, Math.max(1, max - 1));
  const space = cut.lastIndexOf(" ");
  const base = space > 40 ? cut.slice(0, space) : cut;
  return `${base.trimEnd()}…`;
}

export function scrub(text: string): string {
  return text.replace(SECRET, "[redacted]").replace(URL_RE, "").replace(/\s+/g, " ").trim();
}

export function headings(readme: string): string[] {
  const found: string[] = [];
  for (const match of readme.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const heading = match[1]?.replace(/[`*_]/g, "").trim();
    if (heading) found.push(heading);
  }
  return found;
}

export function isTemplateHeading(heading: string, title: string): boolean {
  const key = heading.toLowerCase().replace(/[`*_]/g, "").trim();
  if (TEMPLATE_HEADINGS.has(key)) return true;
  return key === title.toLowerCase().trim();
}

/** First readable sentence, skipping headings, badges, and fences. */
export function firstSentence(text: string): string {
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim();
    if (raw.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !raw) continue;
    if (raw.startsWith("#") || raw.startsWith(">") || raw.startsWith("|") || raw.startsWith("!")) {
      continue;
    }
    const cleaned = scrub(raw.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`]/g, ""));
    if (cleaned.length < 24) continue;
    const sentence = cleaned.split(/(?<=[.!?])\s+/)[0] ?? cleaned;
    return clip(sentence, 220);
  }
  return "";
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(1, Math.max(0, value));
  const rounded = Math.round(clamped * 1000) / 1000;
  if (clamped > 0 && rounded === 0) return 0.001;
  return rounded;
}

const BANNED_EXAMPLE_NAMES = ["maya", "deniz"] as const;

/** Capitalised words that are not people. */
const NOT_A_PERSON = new Set([
  "both", "they", "them", "the", "this", "that", "these", "those", "try", "then", "there",
  "their", "when", "while", "after", "before", "with", "from", "into", "over", "your",
  "you", "and", "but", "for", "not", "one", "two", "just", "here", "now", "right", "still",
  "need", "needs", "have", "has", "can", "could", "would", "should", "also", "each",
  "same", "once", "next", "last", "make", "take", "keep", "ship", "build", "open", "add",
  "use", "put", "let", "get", "see", "ask", "show", "give", "what", "where", "which",
  "who", "how", "why", "all", "any", "our", "his", "her", "its", "she", "him", "was",
  "were", "are", "will", "may", "about", "because", "until", "since", "together",
  "builder", "builders", "project", "projects", "python", "rust", "swift", "kotlin",
  "ruby", "java", "dart", "react", "node", "typescript", "javascript", "receipt",
  "receipts", "whatsapp", "dashboard", "dashboards",
]);

export function pairTextOk(text: string, logins: readonly string[], requireLogin: boolean): boolean {
  const handles = logins.map((login) => login.replace(/^@/, "").trim().toLowerCase()).filter(Boolean);
  const lower = text.toLowerCase();
  if (requireLogin && !handles.some((handle) => lower.includes(handle))) return false;
  for (const banned of BANNED_EXAMPLE_NAMES) {
    if (handles.includes(banned)) continue;
    if (new RegExp(`\\b${banned}\\b`, "i").test(text)) return false;
  }
  const allowed = new Set(handles);
  for (const match of text.matchAll(/\b[A-Z][a-z]{2,}\b/g)) {
    const word = match[0]?.toLowerCase();
    if (!word || allowed.has(word) || NOT_A_PERSON.has(word)) continue;
    return false;
  }
  return true;
}

export function uniqueStrings(values: string[], max: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length === max) break;
  }
  return out;
}

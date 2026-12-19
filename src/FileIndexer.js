// Filters, sorts and classifies scanned files for the recent list.
import { DEFAULT_CONFIG } from "./Config.js";

/** Lower-case extension with the dot (".cs"), or "" when the name has none. */
export function extensionOf(name) {
  const base = String(name ?? "");
  const i = base.lastIndexOf(".");
  if (i <= 0 || i === base.length - 1) return "";
  return base.slice(i).toLowerCase();
}

const CATEGORY_LABELS = {
  ".md": "Markdown", ".markdown": "Markdown", ".mdx": "Markdown",
  ".cs": "C#", ".csx": "C#", ".csproj": "C# Project", ".sln": "Solution", ".razor": "Razor", ".cshtml": "Razor",
  ".json": "JSON", ".jsonc": "JSON",
  ".js": "JavaScript", ".mjs": "JavaScript", ".cjs": "JavaScript", ".jsx": "JavaScript",
  ".ts": "TypeScript", ".tsx": "TypeScript", ".mts": "TypeScript", ".cts": "TypeScript",
  ".py": "Python", ".rb": "Ruby", ".go": "Go", ".rs": "Rust", ".java": "Java", ".kt": "Kotlin", ".swift": "Swift",
  ".c": "C", ".h": "C", ".cpp": "C++", ".cc": "C++", ".cxx": "C++", ".hpp": "C++",
  ".html": "HTML", ".htm": "HTML", ".css": "CSS", ".scss": "SCSS", ".less": "Less", ".vue": "Vue", ".svelte": "Svelte",
  ".sh": "Shell", ".bash": "Shell", ".zsh": "Shell", ".fish": "Shell", ".ps1": "PowerShell",
  ".yml": "YAML", ".yaml": "YAML", ".toml": "TOML", ".xml": "XML", ".sql": "SQL", ".txt": "Text", ".log": "Log",
  ".php": "PHP", ".lua": "Lua", ".dart": "Dart", ".ex": "Elixir", ".exs": "Elixir", ".hs": "Haskell",
};

/** Groups a file by type for the badge in the list. */
export function classify(entry) {
  const ext = entry.ext || extensionOf(entry.name);
  const label = CATEGORY_LABELS[ext] ?? (ext ? ext.slice(1).toUpperCase() || "File" : "File");
  return { ext, label };
}

export function matchesExtensions(entry, extensions) {
  if (!extensions || !extensions.length) return true;
  const ext = entry.ext || extensionOf(entry.name);
  return extensions.includes(ext);
}

/**
 * Filters by extension, sorts newest first, keeps the configured count and
 * attaches a category to every kept file. `total` is the count before limiting.
 */
export function indexFiles(entries, config = DEFAULT_CONFIG) {
  const extensions = config.extensions ?? DEFAULT_CONFIG.extensions;
  const count = Math.max(1, config.count ?? DEFAULT_CONFIG.count);
  const filtered = entries.filter((entry) => matchesExtensions(entry, extensions));
  filtered.sort((a, b) => b.mtime - a.mtime || a.path.localeCompare(b.path));
  const files = filtered.slice(0, count).map((entry) => ({ ...entry, category: classify(entry) }));
  return { files, total: filtered.length };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Compact age for the list: "now", "5m", "3h", "2d", "Mar 3". */
export function formatAge(mtime, now = Date.now()) {
  const diff = Math.max(0, now - mtime);
  const minute = 60000, hour = 60 * minute, day = 24 * hour;
  if (diff < minute) return "now";
  if (diff < hour) return `${Math.floor(diff / minute)}m`;
  if (diff < day) return `${Math.floor(diff / hour)}h`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d`;
  const d = new Date(mtime);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

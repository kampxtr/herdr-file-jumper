// Configuration for File Jumper.
// The CLI (bin/file-jumper) reads the same file: ~/.config/file-jumper/config.json
import { exec, home, readTextFile, writeTextFile } from "herdr";
import { DEFAULT_EDITOR_TYPE, isEditorType } from "./EditorType.js";

export const DEFAULT_CONFIG = Object.freeze({
  extensions: Object.freeze([".cs", ".md"]),
  count: 10,
  defaultEditor: DEFAULT_EDITOR_TYPE, // "vim": config opens in a new Herdr tab
});

export const DEFAULT_EXCLUDE = Object.freeze([".git", "node_modules"]);
export const MAX_COUNT = 200;

export function configDir() {
  return `${home()}/.config/file-jumper`;
}

export function configPath() {
  return `${configDir()}/config.json`;
}

export function messageOf(error) {
  return error?.message ?? String(error ?? "unknown error");
}

/** ".MD", "md", "*.md" → ".md"; anything unusable → "". */
export function normalizeExtension(value) {
  let ext = String(value ?? "").trim().toLowerCase();
  if (!ext) return "";
  if (ext.startsWith("*")) ext = ext.slice(1);
  if (!ext.startsWith(".")) ext = `.${ext}`;
  if (ext === "." || ext.includes("/") || ext.includes("\\")) return "";
  return ext;
}

/**
 * Fills in defaults and drops invalid values.
 * - extensions: array of extensions; an empty array means "all files".
 * - count: how many recent files to show (1..MAX_COUNT, default 10).
 * - defaultEditor: editor type used when none is picked (config file, initial highlight);
 *   one of EditorType.js values ("vim", "code", "obsidian", "system"), default "vim".
 * - exclude: optional extra directory names to skip, on top of .git and node_modules.
 */
export function normalizeConfig(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  let extensions;
  if (Array.isArray(src.extensions)) {
    extensions = [];
    for (const value of src.extensions) {
      const ext = normalizeExtension(value);
      if (ext && !extensions.includes(ext)) extensions.push(ext);
    }
  } else {
    extensions = [...DEFAULT_CONFIG.extensions];
  }

  let count = DEFAULT_CONFIG.count;
  const n = typeof src.count === "string" && src.count.trim() !== "" ? Number(src.count) : src.count;
  if (typeof n === "number" && Number.isFinite(n)) {
    count = Math.max(1, Math.min(MAX_COUNT, Math.floor(n)));
  }

  // .git and node_modules are always skipped; "exclude" adds folder names on top.
  const exclude = [...DEFAULT_EXCLUDE];
  if (Array.isArray(src.exclude)) {
    for (const value of src.exclude) {
      const name = String(value ?? "").trim();
      if (name && !name.includes("/") && !name.includes("\\") && !exclude.includes(name)) exclude.push(name);
    }
  }

  const defaultEditor = isEditorType(src.defaultEditor) ? src.defaultEditor : DEFAULT_EDITOR_TYPE;

  return { extensions, count, defaultEditor, exclude };
}

export function defaultConfigText() {
  const defaults = {
    extensions: [...DEFAULT_CONFIG.extensions],
    count: DEFAULT_CONFIG.count,
    defaultEditor: DEFAULT_CONFIG.defaultEditor,
  };
  return `${JSON.stringify(defaults, null, 2)}\n`;
}

/** Parses config text. A broken file falls back to the defaults and reports why. */
export function parseConfig(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { config: normalizeConfig(null), error: `invalid JSON (${messageOf(e)})`, raw: null };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { config: normalizeConfig(null), error: "the config root must be a JSON object", raw: null };
  }
  return { config: normalizeConfig(raw), error: null, raw };
}

/** Reads the config, creating it with the defaults the first time. */
export async function loadOrInitConfig() {
  const path = configPath();
  let text;
  try {
    text = await readTextFile(path);
  } catch (e) {
    return { config: normalizeConfig(null), error: `cannot read ${path}: ${messageOf(e)}`, created: false, path };
  }
  if (text === null) {
    const fresh = defaultConfigText();
    try {
      await writeTextFile(path, fresh, null);
      return { config: normalizeConfig(null), error: null, created: true, path };
    } catch (first) {
      // The folder may not exist yet: create it and try once more.
      try {
        await exec("mkdir", ["-p", configDir()]);
        await writeTextFile(path, fresh, null);
        return { config: normalizeConfig(null), error: null, created: true, path };
      } catch (e) {
        return { config: normalizeConfig(null), error: `cannot create ${path}: ${messageOf(e)}`, created: false, path };
      }
    }
  }
  const parsed = parseConfig(text);
  return { ...parsed, created: false, path };
}

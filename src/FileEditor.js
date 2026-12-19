// FileEditor — one interface for opening a file: `open(file, mode)`.
// Every editor type in EditorType.js has a subclass here, so callers only pick
// a type (e.g. from the selector) and call open(file, mode). That includes
// opening the config file with the default editor type.
//
// `mode` is an OpenMode from HerdrOpen.js:
//   OpenMode.TAB  — open as a new tab (default)
//   OpenMode.PANE — open as a pane split to the right of the current pane
// Only in-window editors (currently Vim) honour the mode; VS Code, Obsidian and
// System Default ignore it and open the file their usual way.
//
// Platform differences (open / open -a / xdg-open / cmd start) come from
// Platform.js; nothing here compares platform names.
import { exec } from "herdr";
import { messageOf } from "./Config.js";
import { EditorType, DEFAULT_EDITOR_TYPE } from "./EditorType.js";
import { OpenMode, herdrOpen } from "./HerdrOpen.js";
import { platform } from "./Platform.js";

function absOf(file) {
  return typeof file === "string" ? file : file?.abs;
}

async function runOk(command, args, options) {
  try {
    const r = await exec(command, args, options);
    if (r.code === 0) return { ok: true };
    return { ok: false, error: String(r.stderr || r.stdout || `${command} exited with code ${r.code}`).trim() };
  } catch (e) {
    return { ok: false, error: messageOf(e) };
  }
}

/** Runs an argv from Platform.js (e.g. ["open", "-a", app, path]). */
async function runArgv(argv) {
  return runOk(argv[0], argv.slice(1));
}

/** Opens a path with the system's default program (argv from Platform.js). */
async function systemOpen(abs) {
  return runArgv(platform().systemOpenArgs(abs));
}

/** Base interface. Subclasses implement open(file, mode); nothing else is public. */
export class FileEditor {
  constructor(type = DEFAULT_EDITOR_TYPE, options = {}) {
    this.type = type;
    this.root = options.root || undefined; // project folder, used as cwd where it matters
  }

  /**
   * Opens `file` ({ abs, name? } or an absolute path) in `mode` (OpenMode.TAB
   * by default, or OpenMode.PANE). Resolves with { ok: true, ... } or
   * { ok: false, error }.
   */
  async open(_file, _mode = OpenMode.TAB) {
    throw new Error(`FileEditor(${this.type}).open() is not implemented`);
  }
}

/**
 * Vim: runs `vim <file>` inside Herdr via herdr-open.
 *   mode "tab"  → a new Herdr tab named after the file
 *   mode "pane" → a pane split to the right of the current pane
 */
export class VimEditor extends FileEditor {
  constructor(options = {}) {
    super(EditorType.VIM, options);
  }

  async open(file, mode = OpenMode.TAB) {
    const abs = absOf(file);
    if (!abs) return { ok: false, error: "No file selected" };
    try {
      const options = {};
      if (this.root) options.folder = this.root;
      const name = typeof file === "string" ? undefined : file?.name;
      if (name) options.name = name;
      const opened = herdrOpen(mode, ["vim", abs], options);
      return { ok: true, mode: opened.mode };
    } catch (e) {
      return { ok: false, error: messageOf(e) };
    }
  }
}

/**
 * VS Code: `code <file>`; if that fails, opens the Visual Studio Code app bundle
 * where the platform supports it (macOS). Mode is ignored.
 */
export class VSCodeEditor extends FileEditor {
  constructor(options = {}) {
    super(EditorType.CODE, options);
  }

  async open(file, _mode = OpenMode.TAB) {
    const abs = absOf(file);
    if (!abs) return { ok: false, error: "No file selected" };
    const options = this.root ? { cwd: this.root } : undefined;
    const tried = await runOk("code", [abs], options);
    if (tried.ok) return tried;
    // VS Code often has no `code` command on PATH; Platform.js gives the app-bundle argv (or null).
    const appArgv = platform().appOpenArgs("Visual Studio Code", abs);
    if (!appArgv) return tried;
    const app = await runArgv(appArgv);
    if (app.ok) return app;
    return { ok: false, error: `code failed (${tried.error}); Visual Studio Code app failed (${app.error})` };
  }
}

/**
 * Obsidian: opens the Obsidian app where the platform supports it (macOS),
 * falling back to the system opener; elsewhere it just uses the system opener.
 * Mode is ignored.
 */
export class ObsidianEditor extends FileEditor {
  constructor(options = {}) {
    super(EditorType.OBSIDIAN, options);
  }

  async open(file, _mode = OpenMode.TAB) {
    const abs = absOf(file);
    if (!abs) return { ok: false, error: "No file selected" };
    const appArgv = platform().appOpenArgs("Obsidian", abs);
    if (!appArgv) return systemOpen(abs);
    const app = await runArgv(appArgv);
    if (app.ok) return app;
    const fallback = await systemOpen(abs);
    if (fallback.ok) return fallback;
    return { ok: false, error: `Obsidian failed (${app.error}); default opener failed (${fallback.error})` };
  }
}

/** System default: the system's default program for the file type. Mode is ignored. */
export class SystemEditor extends FileEditor {
  constructor(options = {}) {
    super(EditorType.SYSTEM, options);
  }

  async open(file, _mode = OpenMode.TAB) {
    const abs = absOf(file);
    if (!abs) return { ok: false, error: "No file selected" };
    return systemOpen(abs);
  }
}

/** Builds the FileEditor for an editor type from EditorType.js. */
export function createFileEditor(type = DEFAULT_EDITOR_TYPE, options = {}) {
  switch (type) {
    case EditorType.VIM:
      return new VimEditor(options);
    case EditorType.CODE:
      return new VSCodeEditor(options);
    case EditorType.OBSIDIAN:
      return new ObsidianEditor(options);
    case EditorType.SYSTEM:
      return new SystemEditor(options);
    default:
      throw new Error(`Unknown editor type: ${type}`);
  }
}

export default FileEditor;

// Platform.js — the only module that knows which OS Herdr is running on.
// Every other module asks this layer for the command, strategy or label it
// needs (platform().scanner, platform().systemOpenArgs(path), ...) and never
// compares platform names itself.
import { window } from "herdr";

const MACOS = Object.freeze({
  name: "macos",
  /** Label of the platform modifier + Enter in the UI. */
  paneKeyLabel: "⌘Enter",
  /** FileScanner: find(1) + BSD stat; retry with GNU stat if that fails. */
  scanner: Object.freeze({ tool: "find", flavor: "bsd", fallbackFlavor: "gnu" }),
  /** FileEditor: argv that opens a path with the system's default program. */
  systemOpenArgs: (path) => ["open", path],
  /** FileEditor: argv that opens a path with a named app bundle, or null when unsupported. */
  appOpenArgs: (app, path) => ["open", "-a", app, path],
});

const LINUX = Object.freeze({
  name: "linux",
  paneKeyLabel: "Super+Enter",
  /** FileScanner: find(1) + GNU stat; retry with BSD stat if that fails. */
  scanner: Object.freeze({ tool: "find", flavor: "gnu", fallbackFlavor: "bsd" }),
  systemOpenArgs: (path) => ["xdg-open", path],
  appOpenArgs: () => null,
});

const WINDOWS = Object.freeze({
  name: "windows",
  paneKeyLabel: "Super+Enter",
  /** FileScanner: PowerShell walks the tree (find/stat are not available). */
  scanner: Object.freeze({ tool: "powershell" }),
  systemOpenArgs: (path) => ["cmd", "/c", "start", "", path],
  appOpenArgs: () => null,
});

const PROFILES = Object.freeze({ macos: MACOS, linux: LINUX, windows: WINDOWS });

/**
 * The profile for the current platform:
 *   { name, paneKeyLabel, scanner, systemOpenArgs(path), appOpenArgs(app, path) }
 * `window()` is null during `herdr-app check`; that is treated as macOS.
 */
export function platform() {
  const name = window()?.platform ?? "macos";
  return PROFILES[name] ?? MACOS;
}

/** "macos" | "linux" | "windows" — for display/diagnostics only. */
export function platformName() {
  return platform().name;
}

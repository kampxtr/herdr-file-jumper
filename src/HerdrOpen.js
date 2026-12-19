// herdr-open: one thin layer over Herdr that hides *how* a program is opened
// in the window — as a new tab, or as a pane split to the right of the focused
// pane. FileEditor subclasses (and anything else) call herdrOpen() instead of
// knowing about Herdr's commands.
import { run } from "herdr";

export const OpenMode = Object.freeze({
  TAB: "tab", // a new tab in the current space
  PANE: "pane", // a pane split on the right-hand side of the current pane
});

// Herdr's terminal.open "place" for each mode.
const PLACE = Object.freeze({
  [OpenMode.TAB]: "tab",
  [OpenMode.PANE]: "right",
});

export function isOpenMode(value) {
  return value === OpenMode.TAB || value === OpenMode.PANE;
}

/** Human-readable name of an open mode. */
export function openModeName(mode) {
  return mode === OpenMode.PANE ? "pane (split right)" : "tab";
}

/**
 * Opens `argv` in Herdr.
 *   herdrOpen(OpenMode.TAB,  ["vim", "/path/file.cs"], { folder, name })
 *   herdrOpen(OpenMode.PANE, ["vim", "/path/file.cs"], { folder, name })
 *
 * options:
 *   folder — working folder of the new terminal (default: the focused pane's)
 *   name   — tab / pane name (e.g. the file name)
 *
 * An unknown mode falls back to OpenMode.TAB. Returns { mode, place }.
 */
export function herdrOpen(mode, argv, options = {}) {
  if (!Array.isArray(argv) || argv.length === 0) throw new Error("herdrOpen: argv is required");
  const openMode = isOpenMode(mode) ? mode : OpenMode.TAB;
  const place = PLACE[openMode];
  const args = { argv, place };
  if (options.folder) args.folder = options.folder;
  if (options.name) args.name = options.name;
  run("terminal.open", args);
  return { mode: openMode, place };
}

/** Opens argv as a new tab. */
export function herdrOpenTab(argv, options = {}) {
  return herdrOpen(OpenMode.TAB, argv, options);
}

/** Opens argv as a pane split to the right of the current pane. */
export function herdrOpenPane(argv, options = {}) {
  return herdrOpen(OpenMode.PANE, argv, options);
}

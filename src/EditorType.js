// EditorType — the editor types File Jumper knows about.
// Single source of truth for the GUI editor list, the FileEditor factory, and
// anything else that opens a file (including the config file, which uses the
// default editor type: Vim in a new Herdr tab unless config.json says otherwise).

export const EditorType = Object.freeze({
  VIM: "vim",
  CODE: "code",
  OBSIDIAN: "obsidian",
  SYSTEM: "system", // the system's default program for the file type
});

/** Editor types in display order, with what the selector shows for each. */
export const EDITOR_TYPES = Object.freeze([
  Object.freeze({ type: EditorType.VIM, name: "Vim", hint: "Open in a new Herdr tab", glyph: "V", color: "ansi2" }),
  Object.freeze({ type: EditorType.CODE, name: "VS Code", hint: "Open in Visual Studio Code", glyph: "VS", color: "ansi4" }),
  Object.freeze({ type: EditorType.OBSIDIAN, name: "Obsidian", hint: "Open in Obsidian", glyph: "◆", color: "ansi5" }),
  Object.freeze({ type: EditorType.SYSTEM, name: "System Default", hint: "Open with the system default app", glyph: "↗", color: "ansi3" }),
]);

/**
 * The editor type used when no specific one is asked for: opening the config
 * file (shortcut `c`) and the initial highlight in the editor step. config.json
 * can override it with "defaultEditor" (any EditorType value, e.g. "code").
 */
export const DEFAULT_EDITOR_TYPE = EditorType.VIM;

export function isEditorType(value) {
  return EDITOR_TYPES.some((editor) => editor.type === value);
}

/** Display info ({ type, name, hint, glyph, color }) for a type, or null. */
export function editorTypeInfo(type) {
  return EDITOR_TYPES.find((editor) => editor.type === type) ?? null;
}

/** Human-readable name for a type ("VS Code"), falling back to the raw value. */
export function editorTypeName(type) {
  return editorTypeInfo(type)?.name ?? String(type ?? "editor");
}

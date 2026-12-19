// Two-step GUI selector for File Jumper:
//   1. pick one of the recent files (↑/↓ or j/k, Enter, or 1–9),
//   2. pick the editor (Vim, VS Code, Obsidian, System Default).
// Enter opens in a new tab; Cmd+Enter (the platform modifier + Enter) opens in
// a pane split to the right of the current pane. The footer always shows the
// shortcuts, including `c` to open the config file.
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { home } from "herdr";
import { EDITOR_TYPES } from "./EditorType.js";
import { OpenMode } from "./HerdrOpen.js";
import { platform } from "./Platform.js";
import { formatAge } from "./FileIndexer.js";

export const MAX_ROWS = 10;
export const ROW_H = 34;
export const EDITOR_ROW_H = 48;

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function shortPath(path) {
  if (!path) return "";
  const h = home();
  if (path === h) return "~";
  if (path.startsWith(`${h}/`)) return `~${path.slice(h.length)}`;
  return path;
}

export default class FileSelector {
  /**
   * handlers:
   *   onPickFile(index, cx)             a file row was chosen (Enter, digit or click)
   *   onQuickOpen(index, mode, cx)      Cmd+Enter on a file: open it with the default
   *                                     editor in `mode` (OpenMode.PANE), skipping step 2
   *   onPickEditor(type, mode, cx)      an editor type (EditorType.js value) was chosen;
   *                                     mode is OpenMode.TAB (Enter) or OpenMode.PANE (Cmd+Enter)
   *   onOpenConfig(cx)                  open the config file
   *   onRefresh(cx)                     rescan (and re-read the config)
   *   onClose()                         close the overlay
   */
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.stage = "files"; // "files" | "editors"
    this.at = 0; // highlighted file
    this.scroll = 0; // first visible file
    this.editorAt = 0; // highlighted editor
    this.file = null; // file chosen in step 1
    this.count = 0; // number of files currently listed
  }

  setFiles(count) {
    this.count = count;
    if (this.stage !== "files") return;
    this.at = clamp(this.at, 0, Math.max(0, count - 1));
    this.scroll = clamp(this.scroll, 0, Math.max(0, count - MAX_ROWS));
  }

  focusFile(index) {
    if (!this.count) return;
    this.at = clamp(index, 0, this.count - 1);
    this.ensureVisible();
  }

  moveFile(delta) {
    if (!this.count) return;
    this.at = ((this.at + delta) % this.count + this.count) % this.count;
    this.ensureVisible();
  }

  ensureVisible() {
    const visible = Math.min(this.count, MAX_ROWS);
    if (this.at < this.scroll) this.scroll = this.at;
    if (this.at >= this.scroll + visible) this.scroll = this.at - visible + 1;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.count - MAX_ROWS));
  }

  chooseFile(index, cx) {
    if (!this.count) return false;
    this.focusFile(index);
    this.handlers.onPickFile?.(this.at, cx);
    return true;
  }

  /** Opens the highlighted file directly with the default editor in `mode`. */
  quickOpen(index, mode, cx) {
    if (!this.count) return false;
    this.focusFile(index);
    this.handlers.onQuickOpen?.(this.at, mode, cx);
    return true;
  }

  /** Goes to step 2; `editorType` (the config's defaultEditor) becomes the initial highlight. */
  toEditors(file, editorType = null) {
    this.file = file;
    this.stage = "editors";
    const index = EDITOR_TYPES.findIndex((editor) => editor.type === editorType);
    this.editorAt = index >= 0 ? index : 0;
  }

  backToFiles() {
    this.stage = "files";
    this.editorAt = 0;
    this.file = null;
    this.ensureVisible();
  }

  back(cx) {
    this.backToFiles();
    cx.notify();
  }

  /** Keyboard handling for both steps. Returns true when the key was consumed. */
  onKeyDown(e, cx, model) {
    const k = e.key;
    const mods = e.modifiers ?? {};
    const plain = !mods.control && !mods.platform && !mods.alt && !mods.shift;
    // Cmd+Enter (platform modifier + Enter): open in a pane split on the right.
    const cmdEnter = k === "enter" && Boolean(mods.platform) && !mods.control && !mods.alt && !mods.shift;
    const mode = cmdEnter ? OpenMode.PANE : OpenMode.TAB;

    if (this.stage === "files") {
      if (k === "escape") {
        this.handlers.onClose?.();
        return true;
      }
      if (model.busy) return false;
      if (k === "down" || k === "j") {
        this.moveFile(1);
      } else if (k === "up" || k === "k") {
        this.moveFile(-1);
      } else if (k === "pagedown") {
        this.moveFile(MAX_ROWS);
      } else if (k === "pageup") {
        this.moveFile(-MAX_ROWS);
      } else if (k === "home") {
        this.focusFile(0);
      } else if (k === "end") {
        this.focusFile(this.count - 1);
      } else if (k === "enter") {
        if (cmdEnter) {
          if (!this.quickOpen(this.at, mode, cx)) return false;
        } else if (!this.chooseFile(this.at, cx)) {
          return false;
        }
      } else if (plain && k === "c") {
        this.handlers.onOpenConfig?.(cx);
      } else if (plain && k === "r") {
        this.handlers.onRefresh?.(cx);
      } else if (plain && /^[0-9]$/.test(k)) {
        const index = k === "0" ? 9 : Number(k) - 1;
        if (index >= this.count) return false;
        this.chooseFile(index, cx);
      } else {
        return false;
      }
      cx.stop_propagation();
      cx.notify();
      return true;
    }

    // Step 2: editors.
    if (k === "escape") {
      this.handlers.onClose?.();
      return true;
    }
    if (model.busy) return false;
    if (k === "left" || k === "h" || k === "backspace") {
      this.backToFiles();
    } else if (k === "down" || k === "j") {
      this.editorAt = (this.editorAt + 1) % EDITOR_TYPES.length;
    } else if (k === "up" || k === "k") {
      this.editorAt = (this.editorAt + EDITOR_TYPES.length - 1) % EDITOR_TYPES.length;
    } else if (k === "enter") {
      this.handlers.onPickEditor?.(EDITOR_TYPES[this.editorAt].type, mode, cx);
    } else if (plain && k === "c") {
      this.handlers.onOpenConfig?.(cx);
    } else if (plain && /^[1-9]$/.test(k)) {
      const index = Number(k) - 1;
      if (index >= EDITOR_TYPES.length) return false;
      this.editorAt = index;
      this.handlers.onPickEditor?.(EDITOR_TYPES[index].type, OpenMode.TAB, cx);
    } else {
      return false;
    }
    cx.stop_propagation();
    cx.notify();
    return true;
  }

  render(cx, model, ops) {
    const t = model.theme;
    const filesStage = this.stage === "files";
    return v_flex()
      .id("file-jumper")
      .track_focus(ops.handle)
      .on_key_down(ops.onKeyDown)
      .w_full()
      .min_h(0)
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .text_color(t.foreground)
      .child(filesStage ? this.renderFilesHeader(t, model) : this.renderEditorsHeader(t, model))
      .child(filesStage ? this.renderFilesBody(t, model) : this.renderEditorsBody(t, model))
      .child(this.renderFooter(t, model));
  }

  // ── header ────────────────────────────────────────────────────────────────

  renderEscChip(t) {
    return h_flex()
      .id("fj-esc")
      .px(6)
      .py(2)
      .rounded(5)
      .text_size(11)
      .text_color(t.dim)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click(() => this.handlers.onClose?.())
      .child("Esc");
  }

  renderFilesHeader(t, model) {
    const { files, total, config, configError } = model;
    const extLabel = config.extensions.length ? config.extensions.join(" ") : "all files";
    const summary = model.loading
      ? "scanning…"
      : files.length === 0
        ? "nothing to show"
        : total > files.length
          ? `${files.length} of ${total} files`
          : `${files.length} file${files.length === 1 ? "" : "s"}`;

    return v_flex()
      .flex_none()
      .gap(4)
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().text_size(15).font_semibold().text_color(t.foreground).child("Recent Files"))
          .child(div().flex_1().truncate().text_size(11).text_color(t.dim).child(summary))
          .child(this.renderEscChip(t)),
      )
      .child(
        h_flex()
          .items_center()
          .gap(10)
          .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.muted).child(model.root ? shortPath(model.root) : ""))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(`${extLabel} · ${config.count} max`)),
      )
      .when(Boolean(configError), (el) =>
        el.child(
          div()
            .text_size(11)
            .text_color(t.blocked)
            .child(`Config: ${configError}. Using defaults — press c to fix it.`),
        ),
      );
  }

  renderEditorsHeader(t, model) {
    const file = this.file;
    return v_flex()
      .flex_none()
      .gap(2)
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().flex_none().text_size(15).font_semibold().text_color(t.foreground).child("Open with…"))
          .when(Boolean(file), (el) =>
            el.child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.muted).child(file?.path ?? "")),
          )
          .child(
            h_flex()
              .id("fj-back")
              .flex_none()
              .px(6)
              .py(2)
              .rounded(5)
              .text_size(11)
              .text_color(t.muted)
              .cursor_pointer()
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .on_click((_e, cx) => this.back(cx))
              .child("← Back"),
          )
          .child(this.renderEscChip(t)),
      );
  }

  // ── body: files ───────────────────────────────────────────────────────────

  messageBox(t, title, detail, color, rows = 3) {
    return v_flex()
      .id("fj-message")
      .flex_none()
      .h(rows * ROW_H)
      .px(12)
      .gap(5)
      .items_center()
      .justify_center()
      .child(div().text_size(12.5).text_color(color ?? t.muted).child(title))
      .when(Boolean(detail), (el) =>
        el.child(div().max_w(480).text_size(11.5).text_color(t.dim).child(detail)),
      );
  }

  renderFilesBody(t, model) {
    const { files, loading, error, config } = model;
    if (error) {
      return this.messageBox(t, error, "Press r to scan again, or c to edit the config.", t.blocked);
    }
    if (!files.length) {
      if (loading) {
        return this.messageBox(t, model.configError ? "Scanning with default settings…" : "Scanning project files…", null, t.muted);
      }
      const exts = config.extensions.length ? config.extensions.join(", ") : "all files";
      return this.messageBox(
        t,
        "No matching files",
        `Looking for: ${exts}. Press c to edit the config, then r to scan again.`,
        t.muted,
      );
    }

    const visible = Math.min(files.length, MAX_ROWS);
    const start = clamp(this.scroll, 0, files.length - visible);
    this.scroll = start;
    const now = Date.now();
    return v_flex()
      .id("fj-list")
      .flex_none()
      .gap(0)
      .children(files.slice(start, start + visible).map((file, offset) => this.fileRow(t, file, start + offset, now)));
  }

  fileRow(t, file, index, now) {
    const selected = index === this.at;
    return h_flex()
      .id(`fj-file-${index}`)
      .mx(4)
      .px(10)
      .h(ROW_H)
      .flex_none()
      .gap(10)
      .items_center()
      .rounded(7)
      .cursor_pointer()
      .when(selected, (el) => el.bg(t.hover))
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.chooseFile(index, cx))
      .child(div().w(20).flex_none().text_size(11).text_color(selected ? t.accent : t.dim).child(String(index + 1)))
      .child(div().flex_1().min_w(0).truncate().text_size(13).font_medium().text_color(t.foreground).child(file.name))
      .child(div().flex_none().max_w(200).truncate().text_size(11.5).text_color(t.dim).child(file.dir || "."))
      .child(
        div()
          .flex_none()
          .px(6)
          .py(1)
          .rounded(5)
          .bg(t.raised)
          .border_1()
          .border_color(t.border)
          .text_size(10.5)
          .text_color(t.muted)
          .child(file.category?.label ?? "File"),
      )
      .child(h_flex().w(52).flex_none().justify_end().text_size(11).text_color(t.dim).child(formatAge(file.mtime, now)));
  }

  // ── body: editors ─────────────────────────────────────────────────────────

  renderEditorsBody(t, model) {
    return v_flex()
      .id("fj-editors")
      .flex_none()
      .gap(4)
      .pt(2)
      .pb(2)
      .children(EDITOR_TYPES.map((editor, index) => this.editorRow(t, editor, index)));
  }

  editorRow(t, editor, index) {
    const selected = index === this.editorAt;
    const color = t[editor.color] ?? t.accent;
    return h_flex()
      .id(`fj-editor-${editor.type}`)
      .mx(4)
      .px(10)
      .h(EDITOR_ROW_H)
      .flex_none()
      .gap(12)
      .items_center()
      .rounded(8)
      .border_1()
      .border_color(selected ? t.accent : t.border)
      .when(selected, (el) => el.bg(t.hover))
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => {
        this.editorAt = index;
        this.handlers.onPickEditor?.(editor.type, cx);
      })
      .child(
        div()
          .size(28)
          .flex_none()
          .rounded(7)
          .bg(`${color}22`)
          .flex()
          .items_center()
          .justify_center()
          .text_size(11.5)
          .font_bold()
          .text_color(color)
          .child(editor.glyph),
      )
      .child(
        v_flex()
          .flex_1()
          .min_w(0)
          .gap(1)
          .child(div().text_size(13).font_semibold().text_color(t.foreground).child(editor.name))
          .child(div().truncate().text_size(11).text_color(t.dim).child(editor.hint)),
      )
      .child(
        div()
          .flex_none()
          .px(5)
          .py(1)
          .rounded(4)
          .bg(t.raised)
          .border_1()
          .border_color(t.input)
          .text_size(10.5)
          .text_color(t.muted)
          .child(String(index + 1)),
      );
  }

  // ── footer: shortcuts ─────────────────────────────────────────────────────

  keyLabel(t, key) {
    return div()
      .px(5)
      .py(1)
      .rounded(4)
      .bg(t.raised)
      .border_1()
      .border_color(t.input)
      .text_size(10.5)
      .text_color(t.muted)
      .child(key);
  }

  hint(t, key, label) {
    return h_flex().flex_none().items_center().gap(5).child(this.keyLabel(t, key)).child(div().text_size(11).text_color(t.dim).child(label));
  }

  configHint(t) {
    return h_flex()
      .id("fj-config")
      .flex_none()
      .items_center()
      .gap(5)
      .px(3)
      .py(1)
      .rounded(5)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.handlers.onOpenConfig?.(cx))
      .child(this.keyLabel(t, "c"))
      .child(div().text_size(11).text_color(t.muted).child("config file"));
  }

  renderFooter(t, model) {
    const paneKey = platform().paneKeyLabel;
    const hints =
      this.stage === "files"
        ? [["↑↓", "move"], ["Enter", "select"], ["1–9", "pick"], ["r", "refresh"], [paneKey, "right pane"]]
        : [["↑↓", "move"], ["Enter", "open"], [`1–${Math.min(9, EDITOR_TYPES.length)}`, "pick"], ["←", "back"], [paneKey, "right pane"]];
    return h_flex()
      .flex_none()
      .items_center()
      .gap(10)
      .pt(8)
      .border_t(1)
      .border_color(t.border)
      .children(hints.map(([key, label]) => this.hint(t, key, label)))
      .child(div().flex_1())
      .when(Boolean(model.busy), (el) => el.child(div().flex_none().text_size(11).text_color(t.muted).child("opening…")))
      .child(this.configHint(t))
      .child(this.hint(t, "Esc", "close"));
  }
}

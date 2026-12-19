// RecentFiles — the File Jumper GUI mod for Herdr.
//
// Shows the most recently modified files of the focused pane's project
// (filtered by the extensions in ~/.config/file-jumper/config.json), then asks
// which editor to open the chosen file with. Enter opens in a new tab;
// Cmd+Enter opens in a pane split to the right of the current pane.
// `c` opens the config file with the default editor; saving it reloads the list.
import { View } from "gpui-kit";
import { checking, closeOverlay, notify, props, theme, watchFolder } from "herdr";
import { configDir, configPath, loadOrInitConfig, messageOf, normalizeConfig } from "./Config.js";
import { projectRoot, scanFiles } from "./FileScanner.js";
import { indexFiles } from "./FileIndexer.js";
import { DEFAULT_EDITOR_TYPE, EditorType, editorTypeName } from "./EditorType.js";
import { OpenMode } from "./HerdrOpen.js";
import { createFileEditor } from "./FileEditor.js";
import FileSelector from "./FileSelector.js";

export default class RecentFiles extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();

    this.config = normalizeConfig(null);
    this.configPath = configPath();
    this.configError = null;
    this.root = "";
    this.files = [];
    this.total = 0;
    this.loading = true;
    this.error = null;
    this.busy = false;
    this.configBusy = false;
    this.closed = false;
    this.scanToken = 0;

    this.selector = new FileSelector({
      onPickFile: (index, c) => this.pickFile(index, c),
      onQuickOpen: (index, mode, c) => this.quickOpen(index, mode, c),
      onPickEditor: (type, mode, c) => this.pickEditor(type, mode, c),
      onOpenConfig: (c) => this.openConfig(c),
      onRefresh: (c) => this.refresh(c),
      onClose: () => this.dismiss(),
    });

    // During `herdr-app check` init runs for real: never start side effects there.
    if (!checking()) {
      // Safety net: the popup takes the keyboard as soon as it is mounted.
      cx.timer.after(250, () => {
        if (!this.closed) this.handle.focus();
      });
      cx.spawn(async (c) => {
        await this.refresh(c);
        this.watchConfig(c);
      });
    }
  }

  async close(_cx) {
    this.closed = true;
  }

  dismiss() {
    closeOverlay(props().overlay);
  }

  model() {
    return {
      theme: theme(),
      files: this.files,
      total: this.total,
      root: this.root,
      config: this.config,
      configPath: this.configPath,
      configError: this.configError,
      loading: this.loading,
      error: this.error,
      busy: this.busy,
    };
  }

  /** Re-reads the config (creating it on first use) and rescans the project. */
  async refresh(cx) {
    if (checking() || this.closed) return;
    const token = ++this.scanToken;
    this.loading = true;
    this.error = null;
    cx.notify();

    const loaded = await loadOrInitConfig();
    if (token !== this.scanToken || this.closed) return;
    this.config = loaded.config;
    this.configPath = loaded.path;
    this.configError = loaded.error;

    const root = projectRoot();
    this.root = root;
    try {
      const entries = await scanFiles(root, loaded.config);
      if (token !== this.scanToken || this.closed) return;
      const { files, total } = indexFiles(entries, loaded.config);
      this.files = files;
      this.total = total;
      this.selector.setFiles(files.length);
    } catch (e) {
      if (token !== this.scanToken || this.closed) return;
      this.files = [];
      this.total = 0;
      this.selector.setFiles(0);
      this.error = `Cannot scan ${root}: ${messageOf(e)}`;
    }
    this.loading = false;
    cx.notify();
  }

  /** Saving the config file (from the `c` shortcut) refreshes the list. */
  watchConfig(cx) {
    cx.spawn(async (c) => {
      while (!this.closed) {
        try {
          await watchFolder(configDir());
        } catch {
          await c.sleep(2000);
          continue;
        }
        if (this.closed) return;
        await this.refresh(c);
      }
    });
  }

  pickFile(index, cx) {
    if (this.busy) return;
    const file = this.files[index];
    if (!file) return;
    this.selector.toEditors(file, this.config.defaultEditor);
    cx.notify();
  }

  /** Cmd+Enter on a file: open it at once with the default editor, in `mode`. */
  quickOpen(index, mode, cx) {
    if (this.busy) return;
    const file = this.files[index];
    if (!file) return;
    const type = this.config.defaultEditor || DEFAULT_EDITOR_TYPE;
    return this.openWith(type, file, mode, cx);
  }

  /** Step 2: an editor type (and open mode: tab by Enter, pane by Cmd+Enter) was chosen. */
  async pickEditor(type, mode, cx) {
    if (this.busy) return;
    const file = this.selector.file;
    if (!file) return;
    return this.openWith(type, file, mode, cx);
  }

  /** The editor type decides which FileEditor opens the file; `mode` is tab or pane. */
  async openWith(type, file, mode = OpenMode.TAB, cx) {
    if (this.busy) return;
    this.busy = true;
    cx.notify();

    const name = editorTypeName(type);
    let result;
    try {
      const editor = createFileEditor(type, { root: this.root });
      result = await editor.open(file, mode);
    } catch (e) {
      result = { ok: false, error: messageOf(e) };
    }
    this.busy = false;
    this.dismiss();

    if (result?.ok) {
      if (type !== EditorType.VIM) {
        notify({ title: `Opened in ${name}`, body: file.path, level: "success", timeout: 2500 });
      }
    } else {
      notify({
        title: `Could not open with ${name}`,
        body: result?.error || "Unknown error",
        level: "error",
        timeout: 6000,
      });
    }
  }

  async openConfig(_cx) {
    if (this.configBusy) return;
    this.configBusy = true;
    try {
      const abs = this.configPath || configPath();
      // Opening the config goes through the same FileEditor interface, with the
      // default editor type from config.json (Vim in a new Herdr tab by default).
      const editor = createFileEditor(this.config.defaultEditor || DEFAULT_EDITOR_TYPE);
      const result = await editor.open({ abs, name: "config.json" });
      if (!result?.ok) throw new Error(result?.error || "Unknown error");
      notify({ title: "File Jumper config", body: abs, level: "info", timeout: 2500 });
    } catch (e) {
      notify({
        title: "Could not open the config file",
        body: messageOf(e),
        level: "error",
        timeout: 6000,
      });
    } finally {
      this.configBusy = false;
    }
  }

  render(cx) {
    const model = this.model();
    return this.selector.render(cx, model, {
      handle: this.handle,
      onKeyDown: (e, c) => this.selector.onKeyDown(e, c, model),
    });
  }
}

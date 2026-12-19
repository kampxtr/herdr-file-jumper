# file-jumper

快速打开工程里**最近修改过的文件**，不用手动翻目录或把文件拖进 IDE。

它有两种用法，共用同一份配置文件：

| 模式 | 适用场景 | 实现 |
|---|---|---|
| **GUI 模式（Herdr mod）** | 在 Herdr 的 agent 界面里也能用 | Herdr 弹窗：先选文件，再选编辑器 |
| **CLI 模式** | Herdr 的命令行终端 / 任意终端里直接敲 | `fzf` 交互式选择器 + shell 脚本 |

> 安装步骤见 [install.md](install.md)。本文只讲功能和使用方法。

---

## 功能

- **最近修改文件**：扫描当前工程目录，按文件修改时间（mtime）从新到旧排序，取前 `count` 个（默认 10）。
- **扩展名过滤**：默认只看 `.cs`、`.md`；可在配置里增删，或设为 `[]` 显示所有文件。
- **目录排除**：始终跳过 `.git` 和 `node_modules`，可用 `exclude` 追加（例如 C# 项目的 `bin`、`obj`）。
- **GUI 两步选择**：
  1. 文件列表（带编号、文件名、所在目录、类型标签、相对时间）
  2. 编辑器列表（Vim / VS Code / Obsidian / System Default）
- **新标签页 / 右侧分屏**：`Enter` 在新标签页打开；**`Cmd+Enter`**（Linux/Windows 为 `Super+Enter`）在当前面板右侧切分一个 Herdr pane 打开。两步都可用；目前只有 Vim 在窗口内直接分屏/开标签页，其它编辑器仍走各自原来的打开方式。
- **底部快捷键提示**：GUI 列表最下方始终显示快捷键，其中 `⌘Enter right pane` 为右侧分屏，`c` 打开配置文件。
- **配置热刷新**：在 GUI 里按 `c` 用默认编辑器打开配置，保存后弹窗内列表自动刷新；`r` 可手动刷新。
- **默认编辑器统一**：`config.json` 的 `defaultEditor`（默认 `"vim"`）同时决定：
  - GUI 按 `c` 打开配置文件用哪个编辑器；
  - GUI 第 2 步初始高亮哪个编辑器；
  - CLI `recent` / `file-jumper` 不带 editor 参数时用哪个编辑器。
- **可扩展的编辑器类型**：`EditorType.js` 定义可用编辑器；`FileEditor.js` 的 `FileEditor` 接口只暴露 `open(file)`，每种编辑器一个子类。
- **CLI 交互**：`recent [editor]` 通过 `fzf` 选择，`--no-sort` 在输入关键字过滤时仍保持“最近修改在前”的顺序。
- **无副作用**：`file-jumper list` 只打印列表，不启动 fzf、不打开任何程序。

---

## GUI 模式（Herdr mod）

### 打开弹窗

- 本机已绑定快捷键 **`Cmd+O`**（`~/.config/herdr-app/keys.json` 中 `"cmd-o": "mod.open:file-jumper"`）。
- 或命令面板：`Cmd+Shift+P` → 搜索 `File Jumper` → `File Jumper: Open recent file`。
- 或命令：`herdr-app do mod.open '{"name":"file-jumper"}'`（再执行一次关闭弹窗）。

扫描的是**当前聚焦面板所在目录**（工程的当前文件夹）。

### 第 1 步：选择文件

```
Recent Files                                   N 个文件            Esc
~/code/MyApp                                      .cs .md · 10 max
────────────────────────────────────────────────────────────────────────
 1   OrderService.cs            src/Orders          C#        2m
 2   README.md                  .                   Markdown  3h
 ...
────────────────────────────────────────────────────────────────────────
 ↑↓ move   Enter select   1–9 pick   r refresh   ⌘Enter right pane   c config file   Esc close
```

> 第 1 步直接按 `⌘Enter`：用默认编辑器（`defaultEditor`，默认 Vim）把当前文件在**右侧分屏**打开，跳过第 2 步。

### 第 2 步：选择编辑器

```
Open with…  src/Orders/OrderService.cs                     ← Back  Esc
────────────────────────────────────────────────────────────────────────
 [V]  Vim         Open in a new Herdr tab                        1
 [VS] VS Code     Open in Visual Studio Code                     2
 [◆]  Obsidian    Open in Obsidian                               3
 [↗]  System Default  Open with the system default app           4
────────────────────────────────────────────────────────────────────────
 ↑↓ move   Enter open     1–4 pick   ← back   ⌘Enter right pane   c config file   Esc close
```

- 每一行也支持鼠标点击；`Esc` 按钮、`← Back`、`c config file` 都可以点击。
- 列表最下方始终显示快捷键提示，其中 **`c` = 打开配置文件**。
- 编辑器列表由 `EditorType.js` 的 `EDITOR_TYPES` 生成；新增编辑器类型时只需在这里登记，并实现对应的 `FileEditor` 子类。

### 按键一览

**第 1 步（文件列表）**

| 按键 | 作用 |
|---|---|
| `↑` / `↓` 或 `k` / `j` | 上下移动选中项（循环） |
| `PageUp` / `PageDown` | 每次移动 10 行 |
| `Home` / `End` | 跳到第一项 / 最后一项 |
| `Enter` | 选定当前文件，进入第 2 步 |
| `Cmd+Enter`（Linux/Windows：`Super+Enter`） | 用默认编辑器把当前文件在**右侧分屏**打开（跳过第 2 步） |
| `1`–`9`（`0` 代表第 10 项） | 直接选定对应编号的文件，进入第 2 步 |
| `r` | 重新读取配置并重新扫描 |
| `c` | 用默认编辑器（`defaultEditor`，默认 Vim）在新的 Herdr 标签页打开 `~/.config/file-jumper/config.json` |
| `Esc` | 关闭弹窗 |

**第 2 步（编辑器列表）**

| 按键 | 作用 |
|---|---|
| `↑` / `↓` 或 `k` / `j` | 上下移动编辑器（循环） |
| `Enter` | 用当前编辑器打开文件（Vim：新标签页），关闭弹窗 |
| `Cmd+Enter`（Linux/Windows：`Super+Enter`） | 用当前编辑器打开文件；Vim 会在**当前面板右侧切分一个 Herdr pane** 打开 |
| `1`–`4` | 直接选择 Vim / VS Code / Obsidian / System Default 并打开（标签页模式） |
| `←`、`h` 或 `Backspace` | 返回文件列表（保留原选中位置） |
| `c` | 打开配置文件 |
| `Esc` | 关闭弹窗 |

### 各编辑器的打开方式

| 编辑器 | 行为 |
|---|---|
| **Vim** | 通过 `herdr-open` 层在 Herdr 内运行 `vim <文件绝对路径>`：`Enter` 为新建标签页（标签名即文件名，退出 vim 后保留 shell）；`Cmd+Enter` 为在当前面板右侧切分一个 pane 打开。 |
| **VS Code** | 执行 `code <文件>`；macOS 上若失败，回退为 `open -a "Visual Studio Code" <文件>`。 |
| **Obsidian** | macOS 上执行 `open -a Obsidian <文件>`（仅对 Obsidian vault 内的文件有效），失败时回退到系统默认打开方式；其他平台直接交给系统默认打开方式。 |
| **System Default** | 用系统默认程序打开文件（macOS `open <文件>`、Linux `xdg-open <文件>`、Windows `start <文件>`）。 |
| **默认编辑器** | 不是列表里的固定项，而是 `config.json` 的 `defaultEditor`（默认 `"vim"`）：打开配置文件（`c`）时使用它，进入第 2 步时也高亮它，第 1 步按 `Cmd+Enter` 时也用它。 |

> **打开模式（mode）**：`FileEditor.open(file, mode)` 的 `mode` 为 `OpenMode.TAB`（新标签页，默认）或 `OpenMode.PANE`（右侧分屏）。目前只有 Vim 支持这两种窗口内打开方式；VS Code、Obsidian、System Default 会忽略 `mode`，仍按各自原来的方式打开（所以对它们按 `Cmd+Enter` 与按 `Enter` 效果相同）。

- 外部打开方式（VS Code / Obsidian / System Default）启动成功会有短提示；失败会弹出错误通知并附带原因；Vim 直接在新标签页中可见，不额外弹提示。
- 列表只显示前 `count` 个文件（默认 10 个），超过 10 个时用 `↑`/`↓` 滚动，右上角会显示 `10 of N files`。
- 如果配置文件是非法 JSON，弹窗顶部会用红色提示，并临时按默认配置扫描；按 `c` 修好后保存，列表会自动刷新。

---

## CLI 模式

CLI 需要在**工程目录下**运行（扫描当前目录 `pwd`）。

### 命令

```sh
recent                  # 选最近文件，用 config.json 的 defaultEditor 打开（默认 vim，在本终端前台打开）
recent vim              # 选最近文件，在当前终端前台用 vim 打开
recent code             # 选最近文件，用 VS Code 打开
recent obsidian         # 选最近文件，用 Obsidian（或系统默认程序）打开
recent system           # 选最近文件，用系统默认程序打开
file-jumper             # 同 recent：不带 editor 参数时使用 config.json 的 defaultEditor（默认 vim）
recent <其他命令>       # 选最近文件，交给系统默认打开方式（macOS 为 open）
```

`recent` 和 `file-jumper` 共用同一份 `config.json`：把 `defaultEditor` 改成 `"code"` 后，
GUI 的 `c`、第 2 步初始高亮、CLI 不带参数的默认编辑器全部变成 VS Code。

### 脚本子命令

```sh
file-jumper [editor]    # 等价于 recent [editor]
file-jumper recent [editor]
file-jumper list        # 不启动 fzf，直接打印最近文件列表
file-jumper init        # 创建默认配置文件（已存在则提示）
file-jumper config      # 打印配置文件路径（不存在时自动创建）
file-jumper --help
```

### 使用说明

- 按修改时间从新到旧排序，只取前 `count` 个，按配置的 `extensions` 过滤。
- 始终跳过 `.git` 和 `node_modules` 目录（不会进入其子目录）；`exclude` 可追加其它要跳过的目录名。
- fzf 选项：`--height=80% --reverse --border --no-sort --prompt="Recent Files > "`。其中 `--no-sort` 让输入关键字过滤时仍保持“最近修改在前”的顺序。
- 在 fzf 里直接键入即可过滤，`Enter` 选中，`Esc` 取消。
- 选中后：`vim` 在当前终端前台打开；`code` 调用 `code` 命令；`obsidian` 在 macOS 上检测到 Obsidian 应用时用 `open -a Obsidian`，否则交给系统默认打开方式；`system` 直接交给系统默认打开方式。
- 不带 editor 参数时（`recent` / `file-jumper` / `file-jumper recent`）使用 `config.json` 的 `defaultEditor`（默认 `"vim"`，配置不存在时会自动创建）；带 editor 参数时（如 `recent code`）以参数为准。
- 环境变量：`FILE_JUMPER_CONFIG` 可指定配置文件路径；`FILE_JUMPER_CONFIG_DIR` 可指定配置目录。

---

## 配置文件

位置：`~/.config/file-jumper/config.json`（GUI 与 CLI 共用）。首次打开 GUI 弹窗或首次运行 `file-jumper` 时自动创建：

```json
{
  "extensions": [".cs", ".md"],
  "count": 10,
  "defaultEditor": "vim"
}
```

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `extensions` | 字符串数组 | `[".cs", ".md"]` | 要显示的文件扩展名。大小写不敏感；可写 `"cs"`、`"*.cs"`，都会规范成 `".cs"`。**空数组 `[]` 表示所有文件**。 |
| `count` | 数字 | `10` | 列表显示的文件数量（按修改时间倒序取前 N 个）。GUI 允许 1–200，超出会被夹到范围内；非法值回退为 10。 |
| `defaultEditor` | 字符串（可选） | `"vim"` | 两种模式共用的默认编辑器类型：`"vim"`、`"code"`、`"obsidian"`、`"system"`（CLI 中 `"default"` 视为 `"system"` 的别名）。GUI：按 `c` 打开配置、第 2 步初始高亮。CLI：不带 editor 参数时的默认编辑器。非法值回退为 `"vim"`。 |
| `exclude` | 字符串数组（可选） | 无（内置跳过 `.git`、`node_modules`） | **额外**跳过的目录名（任意层级），例如 `["bin", "obj"]`。`.git` 和 `node_modules` 始终会被跳过。 |

示例：C# 项目，配置用 VS Code 打开

```json
{
  "extensions": [".cs", ".md", ".json"],
  "count": 15,
  "defaultEditor": "code",
  "exclude": ["bin", "obj", ".vs"]
}
```

### 修改配置后如何生效

- **GUI**：在弹窗中按 `c`（或点击底部的 `c config file`）用默认编辑器打开配置文件（默认 Vim，在新的 Herdr 标签页中）；保存后弹窗内的列表会自动刷新（mod 监听配置目录变化），也可以按 `r` 手动刷新。弹窗关闭后重新打开也会重新读取配置。
- 修改 `defaultEditor` 后，下一次按 `c` 或下一次进入第 2 步即生效（改了配置后建议先关闭当前 Vim 标签页再按 `c`，或保存后先 `Esc` 关闭弹窗再重新 `Cmd+O` 打开）。
- **CLI**：每次运行都会读取最新配置，无需重启任何东西。

---

## 目录结构

```
file-jumper/
├── README.md            本文件：功能介绍与使用说明
├── install.md           安装流程与已验证的安装/验证命令
├── mod.json             Herdr mod 声明（弹窗位置/大小、命令面板入口）
├── main.js              Herdr mod 入口（必须位于 mod 根目录）：重新导出 src/RecentFiles.js
└── src/                 全部代码
    ├── RecentFiles.js   RecentFiles 主视图：负责扫描调度、配置监听、打开编辑器
    ├── Config.js        配置读取/初始化/规范化
    ├── FileScanner.js   扫描文件、获取修改时间（策略由 Platform.js 提供）
    ├── FileIndexer.js   排序、过滤、分类、相对时间格式化
    ├── FileSelector.js  两步交互选择界面（文件列表 → 编辑器列表）与键盘处理
    ├── HerdrOpen.js     herdr-open 层：隐藏“开新标签页 / 右侧分屏 pane”的区别（OpenMode、herdrOpen）
    ├── EditorType.js    定义可用的编辑器类型（Vim / VS Code / Obsidian / System Default）及界面信息
    ├── FileEditor.js    FileEditor 接口 open(file, mode) 及各编辑器实现、工厂函数
    ├── Platform.js      唯一判断操作系统的地方：向下游提供扫描策略、打开命令、修饰键文案等
    └── bin/
        └── file-jumper  CLI 模式脚本（fzf）
```

> `mod.json` 和 `main.js` 是 Herdr 规定必须放在 mod 根目录的两个文件；`main.js` 只有一行 `export { default } from "./src/RecentFiles.js"`，其余代码全部在 `src/`。

## 设计说明（对应 `plan.md`）

- `RecentFiles`（`src/RecentFiles.js`）组合四个模块：
  - `FileScanner.js`：扫描当前工程目录，获取每个匹配文件的修改时间。
  - `FileIndexer.js`：按扩展名过滤、按修改时间倒序排序、截取 `count` 个，并给每个文件打上类型标签（Markdown / C# / JSON …）。
  - `FileSelector.js`：两步交互界面与键盘/鼠标处理，底部固定显示快捷键（含 `c` 打开配置）；编辑器列表和进入第 2 步后向下传递的都是 `EditorType.js` 里的 editorType。
  - `HerdrOpen.js`：**herdr-open 层**，封装 Herdr 的 `terminal.open`，对外只暴露 `herdrOpen(mode, argv, { folder, name })`（及 `OpenMode`、`herdrOpenTab`、`herdrOpenPane`），调用方不需要知道新标签页（`place: "tab"`）和右侧分屏（`place: "right"`）的区别。
  - `EditorType.js`：定义可用编辑器类型（`EditorType.VIM` / `CODE` / `OBSIDIAN` / `SYSTEM`）、界面展示顺序 `EDITOR_TYPES` 和默认类型 `DEFAULT_EDITOR_TYPE = EditorType.VIM`。
  - `FileEditor.js`：`class FileEditor` 接口为 `open(file, mode)`（`mode` 默认 `OpenMode.TAB`，或 `OpenMode.PANE`）；`VimEditor`、`VSCodeEditor`、`ObsidianEditor`、`SystemEditor` 分别实现它，`createFileEditor(type, { root })` 按 editorType 创建实例。只有 `VimEditor` 使用 `mode`（经 `herdrOpen` 开标签页或右侧分屏），其它实现忽略 `mode`。各类编辑器不判断操作系统，使用的打开命令均来自 `Platform.js`。
  - `Platform.js`：**唯一判断操作系统的地方**（读取 `window().platform`）。下游只拿现成的信息：`scanner`（FileScanner：`find` 的 BSD/GNU stat 或 PowerShell）、`systemOpenArgs(path)`（系统默认程序打开命令）、`appOpenArgs(app, path)`（命名 app 打开命令，不支持时为 `null`）、`paneKeyLabel`（`⌘Enter` / `Super+Enter`）。CLI 脚本 `src/bin/file-jumper` 同样只在文件顶部做一次 `uname -s` 判断，之后使用解析好的 `STAT_ARGS`、`OPEN_CMD`、`OBSIDIAN_APP`。
- 快捷键传递：`FileSelector.onKeyDown` 把 `Enter` 映射为 `OpenMode.TAB`、`Cmd+Enter` 映射为 `OpenMode.PANE`，经 `onPickEditor(type, mode, cx)`（第 2 步）或 `onQuickOpen(index, mode, cx)`（第 1 步，用 `defaultEditor`）传给 `RecentFiles` 的 `openWith(type, file, mode, cx)`。
- 打开配置（`c`）同样走 `FileEditor` 接口：`createFileEditor(config.defaultEditor || DEFAULT_EDITOR_TYPE).open({ abs: configPath, name: "config.json" })`，默认 `defaultEditor = "vim"`，所以配置在新 Herdr 标签页用 Vim 打开，而不是交给系统默认程序（Xcode 等）。
- `defaultEditor` 也是第 2 步的初始高亮项（`FileSelector.toEditors(file, config.defaultEditor)`）。
- `Config.js` 负责 `config` 的初始化、读取与规范化，和 `src/bin/file-jumper` 读取同一个 JSON 文件。
- 扫描性能：macOS/Linux 使用一次 `find … -exec stat … {} +`（剪枝 `.git`、`node_modules` 及 `exclude`），不逐个文件启动进程；扫描结果在 JS 中按修改时间排序。

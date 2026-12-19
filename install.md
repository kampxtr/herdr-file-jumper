# file-jumper 安装流程

本文只讲**怎么安装**，以及在本机（macOS）实际执行并验证过的命令。
功能、按键、配置字段和 CLI 用法见 [README.md](README.md)。

---

## 0. 环境要求

- **Herdr**（`herdr-app`、`herdr-core`）：GUI 模式需要。
- **bash、find、stat、sort**：CLI 模式需要（macOS 自带）。
- **fzf**：CLI 模式需要。`brew install fzf` 装不上时见 [2.1 备选做法](#21-安装-fzf)。
- **Go**（仅当需要用源码构建 fzf 时）。
- 编辑器（可选）：`vim`（macOS 自带）、`code`（VS Code）、Obsidian。

假设本仓库位于当前目录，且 `file-jumper/` 是它的子目录。

---

## 1. 本机已执行并验证的安装结果

| 项目 | 位置 / 状态 |
|---|---|
| Herdr mod | `~/.config/herdr-app/mods/file-jumper/`，`herdr-app check` 通过 |
| 打开弹窗快捷键 | `~/.config/herdr-app/keys.json` → `"global"` 下 `"cmd-o": "mod.open:file-jumper"` |
| CLI 脚本 | `~/.local/bin/file-jumper`（可执行） |
| fzf | `~/.local/bin/fzf`（v0.76.0，源码构建；`brew install fzf` 在本机失败，见 2.1） |
| `recent()` 函数 | 已追加到 `~/.zshrc` 的 `# >>> file-jumper >>>` 块 |
| 配置文件 | `~/.config/file-jumper/config.json`（`extensions: [".cs", ".md"]`, `count: 10`, `defaultEditor: "vim"`） |

新机器按下面第 2、3 节执行即可。

---

## 2. 安装步骤

### 2.1 安装 fzf

首选：

```sh
brew install fzf
which fzf && fzf --version
```

**本机情况**：macOS 14 上 Homebrew 已不提供 fzf 二进制包，`brew install fzf` 改为源码编译，并因 `proxy.golang.org` 超时失败：

```
go: github.com/charlievieth/fastwalk@v1.0.14: Get "https://proxy.golang.org/...": dial tcp ...: i/o timeout
```

**备选做法（本机已执行并验证）**：从 fzf v0.76.0 源码用 Go 构建到 `~/.local/bin/fzf`（`~/.local/bin` 已在 `PATH` 中）：

```sh
mkdir -p /tmp/fzf-build && cd /tmp/fzf-build
curl -sL -m 120 -o fzf.tar.gz https://github.com/junegunn/fzf/archive/refs/tags/v0.76.0.tar.gz
tar xzf fzf.tar.gz
cd fzf-0.76.0
GOPROXY=https://goproxy.cn,direct GOSUMDB=sum.golang.google.cn \
  /opt/homebrew/opt/go/bin/go build \
    -trimpath \
    -ldflags "-s -w -X main.version=0.76.0 -X main.revision=homebrew" \
    -o fzf .
install -m 755 fzf ~/.local/bin/fzf
fzf --version
```

- `fzf --version` 输出：`0.76.0 (homebrew)`。
- 如果 `go` 已在 `PATH` 中，构建命令可简化为：
  ```sh
  GOPROXY=https://goproxy.cn,direct GOSUMDB=sum.golang.google.cn go build -o ~/.local/bin/fzf .
  ```
- 验证过滤可用：`printf 'alpha\nbeta\ngamma\n' | fzf --filter=be` → `beta`。
- fzf 的 shell 补全/按键绑定（`$(brew --prefix)/opt/fzf/install`）对 `recent` 不是必需的。

### 2.2 安装 GUI mod（Herdr mod）

在本仓库根目录执行：

```sh
rm -rf ~/.config/herdr-app/mods/file-jumper
cp -R file-jumper ~/.config/herdr-app/mods/file-jumper
herdr-app check ~/.config/herdr-app/mods/file-jumper
```

- 成功输出：`check passed: /Users/<you>/.config/herdr-app/mods/file-jumper`。
- 如果 `file-jumper/` 里有 Vim 的 `.swp` 交换文件，会被一起复制，不影响 mod；可用 `rm -f ~/.config/herdr-app/mods/file-jumper/.*.swp` 清掉。
- `mod.json` 是 `"place": "none"`，**不会**自动停靠侧栏，只以弹窗方式打开。
- Herdr 对 `mods/` 下的文件热重载，保存即生效；升级时重复本节命令即可。

### 2.3 绑定打开弹窗的快捷键

编辑 `~/.config/herdr-app/keys.json`，在 `"global"` 里加一行（本机已加）：

```json
"cmd-o": "mod.open:file-jumper"
```

- Linux/Windows 用 `"ctrl-o"` 代替 `"cmd-o"`。
- 保存后即时生效；如果该键已被占用，换一个未使用的键。
- 不绑定也可以用：命令面板 `Cmd+Shift+P` → `File Jumper: Open recent file`，或 `herdr-app do mod.open '{"name":"file-jumper"}'`。
- 验证 `keys.json` 没写错：`herdr-app status` 的 `"errors"` 应为 `[]`，且 `~/.config/herdr-app/keys.error` 不存在。

### 2.4 安装 CLI 脚本

在本仓库根目录执行：

```sh
mkdir -p ~/.local/bin
cp file-jumper/src/bin/file-jumper ~/.local/bin/file-jumper
chmod +x ~/.local/bin/file-jumper
bash -n ~/.local/bin/file-jumper
which file-jumper
```

- `which file-jumper` 应输出 `~/.local/bin/file-jumper`；如果找不到，确认 `~/.zshrc` 里有 `export PATH="$HOME/.local/bin:$PATH"`。

### 2.5 在 `~/.zshrc` 中添加 `recent()`

把下面整块追加到 `~/.zshrc`（本机已追加）：

```zsh
# >>> file-jumper >>>
# Pick a recently modified project file with fzf and open it in an editor.
# Usage: recent [vim|code|obsidian|system]   (default: config.json's defaultEditor)
recent() {
    file-jumper "$@"
}
# <<< file-jumper <<<
```

然后：

```sh
source ~/.zshrc
```

`recent` 不带参数时使用配置里的 `defaultEditor`（默认 `"vim"`），与 GUI 共用同一个设置。

### 2.6 初始化配置文件

配置文件由 GUI 首次打开或 CLI 首次运行时自动创建；也可以手动执行：

```sh
file-jumper init
file-jumper config      # 打印配置路径
```

默认内容（`~/.config/file-jumper/config.json`）：

```json
{
  "extensions": [".cs", ".md"],
  "count": 10,
  "defaultEditor": "vim"
}
```

字段说明见 [README.md](README.md#配置文件)。

---

## 3. 安装后验证（均为已执行过的命令）

```sh
# GUI mod
herdr-app check ~/.config/herdr-app/mods/file-jumper
herdr-app status | grep -A3 'errors'          # "errors": []

# CLI
fzf --version                                  # 0.76.0 (homebrew)
which file-jumper fzf
file-jumper --help
zsh -ic 'whence -w recent file-jumper fzf'     # recent: function / file-jumper: command / fzf: command

# 在任意工程目录下
cd <工程目录>
file-jumper list                               # 按修改时间倒序打印最近文件
```

手工验证 GUI：

```sh
herdr-app do mod.open '{"name":"file-jumper"}'   # 打开弹窗
# 再执行一次同一命令即关闭
```

或在 Herdr 里直接按 `Cmd+O`：应弹出 `Recent Files` 列表；按 `Enter` 进入 `Open with…`（Vim / VS Code / Obsidian / System Default）；`Esc` 关闭；列表底部有 `c config file` 提示，按 `c` 会在新的 Herdr 标签页用 Vim 打开 `~/.config/file-jumper/config.json`。

CLI 手工验证：

```sh
cd <工程目录>
recent              # fzf 弹出最近文件 → 回车用 Vim 打开（defaultEditor = vim）
recent code         # 用 VS Code 打开
file-jumper list    # 不启动 fzf，直接打印最近文件列表
```

---

## 4. 升级

```sh
# GUI mod
rm -rf ~/.config/herdr-app/mods/file-jumper
cp -R file-jumper ~/.config/herdr-app/mods/file-jumper
herdr-app check ~/.config/herdr-app/mods/file-jumper

# CLI
cp file-jumper/src/bin/file-jumper ~/.local/bin/file-jumper
chmod +x ~/.local/bin/file-jumper
```

`keys.json`、`~/.zshrc` 和 `~/.config/file-jumper/config.json` 升级时无需重做。

---

## 5. 卸载

```sh
# GUI mod
rm -rf ~/.config/herdr-app/mods/file-jumper

# CLI
rm -f ~/.local/bin/file-jumper
rm -f ~/.local/bin/fzf        # 仅当 fzf 是用 2.1 的备选做法装到 ~/.local/bin 时
# 从 ~/.zshrc 删除 "# >>> file-jumper >>>" 到 "# <<< file-jumper <<<" 的整块，然后：
source ~/.zshrc

# 配置（可选，删除后扩展名/数量/默认编辑器恢复默认）
rm -rf ~/.config/file-jumper
```

如果之前在 `~/.config/herdr-app/keys.json` 里加过 `"cmd-o": "mod.open:file-jumper"`，一并删除该行。

---

## 6. 安装排错

- **`brew install fzf` 失败（`go mod download … i/o timeout`）**：用 2.1 的备选做法，从源码构建到 `~/.local/bin/fzf`。
- **`fzf is not installed` / `fzf: command not found`**：确认 `which fzf` 能找到；若装在 `~/.local/bin`，确认 `~/.local/bin` 在 `PATH` 中。
- **`recent: command not found` 但 `file-jumper` 可用**：`~/.zshrc` 里没加 `recent()` 或没执行 `source ~/.zshrc`。
- **`file-jumper: command not found`**：脚本没复制到 `~/.local/bin/file-jumper`，或 `~/.local/bin` 不在 `PATH` 中。
- **`herdr-app check` 失败**：按报错修 `file-jumper/` 里的源码，重新复制并 `check`；Herdr 对无效 mod 会保留上一版，错误见 `herdr-app status` 的 `errors`。
- **`Cmd+O` 没反应**：检查 `keys.json` 的 JSON 是否合法、`~/.config/herdr-app/keys.error` 是否存在、`herdr-app status` 的 `errors` 是否为空；并确认 `cmd-o` 没有被其它绑定覆盖。
- **弹窗显示 `Cannot scan …`**：当前聚焦面板所在目录不存在或不可读；在对应工程目录下重新打开弹窗，或按 `r` 重试。

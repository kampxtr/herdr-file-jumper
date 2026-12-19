// Scans the focused pane's project folder for files and their modification times.
import { exec, focused, home, panes, spaces } from "herdr";
import { DEFAULT_CONFIG, DEFAULT_EXCLUDE } from "./Config.js";
import { extensionOf } from "./FileIndexer.js";
import { platform } from "./Platform.js";

const TAB = "\t";

export function trimSlash(path) {
  const s = String(path ?? "");
  if (!s || s === "/") return s || "/";
  return s.replace(/[\\/]+$/, "") || "/";
}

/** The folder of the focused pane (falling back to the active space's folder). */
export function projectRoot() {
  const space = spaces().find((s) => s.active);
  const list = panes();
  const f = focused();
  const pane = (f?.pane && list.find((p) => p.pane === f.pane)) || list.find((p) => p.focused);
  const cwd = pane?.cwd || f?.cwd || space?.folder || home();
  return trimSlash(cwd || home());
}

/** Builds the entry shape used by FileIndexer and the UI. */
export function makeEntry(root, relPath, mtimeMs) {
  const rel = String(relPath).replace(/\\/g, "/").replace(/^\.\//, "");
  const i = rel.lastIndexOf("/");
  const dir = i >= 0 ? rel.slice(0, i) : "";
  const name = i >= 0 ? rel.slice(i + 1) : rel;
  return {
    path: rel,
    abs: root === "/" ? `/${rel}` : `${root}/${rel}`,
    dir,
    name,
    ext: extensionOf(name),
    mtime: mtimeMs,
  };
}

/** Parses "mtime<TAB>absolute path" lines printed by stat. */
export function parseStatLines(stdout, root, exclude = DEFAULT_EXCLUDE) {
  const skip = new Set(exclude);
  const prefix = root.endsWith("/") ? root : `${root}/`;
  const out = [];
  for (const line of String(stdout ?? "").split("\n")) {
    if (!line) continue;
    const sep = line.indexOf(TAB);
    if (sep < 0) continue;
    const mtime = Number(line.slice(0, sep)) * 1000;
    const abs = line.slice(sep + 1);
    if (!Number.isFinite(mtime) || !abs) continue;
    let rel = abs;
    if (rel.startsWith(prefix)) rel = rel.slice(prefix.length);
    else if (rel.startsWith("./")) rel = rel.slice(2);
    if (!rel) continue;
    const parts = rel.split("/");
    if (parts.some((part) => skip.has(part))) continue;
    if (parts[parts.length - 1] === "") continue;
    out.push(makeEntry(root, rel, mtime));
  }
  return out;
}

function findArgs(root, extensions, exclude, flavor) {
  const args = [root];
  if (exclude.length) {
    args.push("(");
    exclude.forEach((name, i) => {
      if (i) args.push("-o");
      args.push("-name", name);
    });
    args.push(")", "-prune", "-o");
  }
  args.push("-type", "f");
  if (extensions.length) {
    args.push("(");
    extensions.forEach((ext, i) => {
      if (i) args.push("-o");
      args.push("-iname", `*${ext}`);
    });
    args.push(")");
  }
  // BSD stat (macOS): -f "%m<TAB>%N"; GNU stat (Linux): -c "%Y<TAB>%n".
  const bsd = flavor === "bsd";
  const format = bsd ? `%m${TAB}%N` : `%Y${TAB}%n`;
  args.push("-exec", "stat", ...(bsd ? ["-f", format] : ["-c", format]), "{}", "+");
  return args;
}

async function scanWithFind(root, extensions, exclude, flavor) {
  const r = await exec("find", findArgs(root, extensions, exclude, flavor), { cwd: root, timeout: 30000 });
  // find exits 1 when a subfolder is unreadable even though it printed the rest.
  if (r.code !== 0 && !String(r.stdout ?? "").trim()) {
    throw new Error(String(r.stderr ?? "").trim() || `find exited with code ${r.code}`);
  }
  return parseStatLines(r.stdout, root, exclude);
}

function psQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

// Windows: walk the tree with PowerShell (find/stat are not available there).
async function scanWithPowerShell(root, extensions, exclude) {
  const skip = exclude.map(psQuote).join(",");
  const exts = extensions.map(psQuote).join(",");
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
    `$root = ${psQuote(root)}`,
    `$skip = @(${skip})`,
    `$exts = @(${exts})`,
    "$out = New-Object System.Collections.Generic.List[string]",
    "$stack = New-Object System.Collections.Generic.Stack[string]",
    "$stack.Push($root)",
    "while ($stack.Count -gt 0) {",
    "  $dir = $stack.Pop()",
    "  try { $items = Get-ChildItem -LiteralPath $dir -Force -ErrorAction Stop } catch { if ($dir -eq $root) { throw }; continue }",
    "  foreach ($it in $items) {",
    "    if ($it.PSIsContainer) {",
    "      if (($skip -notcontains $it.Name) -and (-not ($it.Attributes -band [IO.FileAttributes]::ReparsePoint))) { $stack.Push($it.FullName) }",
    "    } elseif (($exts.Count -eq 0) -or ($exts -contains $it.Extension.ToLower())) {",
    "      $sec = [int64]([DateTimeOffset]$it.LastWriteTimeUtc).ToUnixTimeSeconds()",
    "      $out.Add([string]$sec + [char]9 + $it.FullName)",
    "    }",
    "  }",
    "}",
    "[Console]::Out.Write(($out -join [Environment]::NewLine))",
  ].join("\n");
  const r = await exec("powershell", ["-NoProfile", "-Command", script], { cwd: root, timeout: 60000 });
  if (r.code !== 0) throw new Error(String(r.stderr ?? "").trim() || `powershell exited with code ${r.code}`);
  return parseStatLines(r.stdout.replace(/\r\n/g, "\n"), root, exclude);
}

/**
 * Lists every matching file under root with its mtime (ms since the epoch).
 * Platform.js says which scanner to use: find + stat (BSD or GNU flavor) or PowerShell.
 */
export async function scanFiles(root, config = DEFAULT_CONFIG) {
  const extensions = config.extensions ?? [...DEFAULT_CONFIG.extensions];
  const exclude = config.exclude ?? [...DEFAULT_EXCLUDE];
  const scanner = platform().scanner;
  if (scanner.tool === "powershell") return scanWithPowerShell(root, extensions, exclude);
  try {
    return await scanWithFind(root, extensions, exclude, scanner.flavor);
  } catch (e) {
    // Retry with the other stat flavor in case the first one is unavailable.
    if (!scanner.fallbackFlavor) throw e;
    try {
      return await scanWithFind(root, extensions, exclude, scanner.fallbackFlavor);
    } catch {
      throw e;
    }
  }
}

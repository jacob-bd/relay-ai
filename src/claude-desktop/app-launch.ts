import { execSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as p from '@clack/prompts';
import { linuxLaunchEnv } from '../linux-display.js';

const CLAUDE_BUNDLE_ID = 'com.anthropic.claudefordesktop';

export function claudeAppSupported(): void {
  if (
    process.platform !== 'darwin'
    && process.platform !== 'win32'
    && process.platform !== 'linux'
  ) {
    throw new Error('Claude Desktop launch is supported on macOS, Windows, and Linux only.');
  }
}

function run(cmd: string, encoding: BufferEncoding = 'utf8'): string {
  return execSync(cmd, { encoding, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

function runPowerShell(script: string): string {
  return run(`powershell.exe -NoProfile -Command ${JSON.stringify(script)}`);
}

function darwinAppCandidates(): string[] {
  return [
    '/Applications/Claude.app',
    join(homedir(), 'Applications', 'Claude.app'),
  ];
}

function winLocalAppData(): string {
  return process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local');
}

function winClaudeExeCandidates(): string[] {
  const local = winLocalAppData();
  const bases = [
    // Squirrel install folder used by the Anthropic Claude desktop installer.
    join(local, 'AnthropicClaude'),
    join(local, 'Programs', 'Claude'),
    join(local, 'Claude'),
  ];
  const out: string[] = [];
  for (const base of bases) {
    out.push(join(base, 'Claude.exe'));
    try {
      if (existsSync(base)) {
        for (const name of readdirSync(base)) {
          if (name.startsWith('app-')) {
            out.push(join(base, name, 'Claude.exe'));
          }
        }
      }
    } catch { /* ignore */ }
  }
  return out;
}

function linuxClaudeCandidates(): string[] {
  return [
    // Wrapper launcher installed by the .deb/.rpm — sets up the Electron sandbox.
    '/usr/bin/claude-desktop',
    '/usr/lib/claude-desktop/claude-desktop',
    '/opt/Claude/claude-desktop',
    join(homedir(), '.local', 'bin', 'claude-desktop'),
  ];
}

function linuxWhichClaude(): string | null {
  try {
    const out = run('command -v claude-desktop');
    return out && existsSync(out) ? out : null;
  } catch {
    return null;
  }
}

/**
 * PIDs of every claude-desktop process (main + Electron helpers).
 * `pgrep -x` matches the exact process name only — never a substring — so it
 * can't collide with `relay-ai claude-app` or unrelated processes.
 */
function linuxMatchingPids(): number[] {
  try {
    const out = run('pgrep -x claude-desktop');
    return out
      .split(/\s+/)
      .map(s => Number.parseInt(s, 10))
      .filter(n => Number.isFinite(n) && n > 0);
  } catch {
    // pgrep exits non-zero (→ throws) when there are no matches.
    return [];
  }
}

/**
 * The Electron main process is the only claude-desktop process launched
 * without a `--type=` flag (helpers are `--type=renderer|gpu-process|zygote|…`).
 * Signalling it triggers a graceful whole-app shutdown.
 */
function linuxMainPid(): number | null {
  const pids = linuxMatchingPids();
  for (const pid of pids) {
    try {
      // /proc/<pid>/cmdline is NUL-separated; helpers carry a --type= arg.
      const cmdline = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
      if (!cmdline.includes('--type=')) return pid;
    } catch {
      /* process may have exited between listing and read */
    }
  }
  return pids[0] ?? null;
}

function linuxQuit(): void {
  const pid = linuxMainPid();
  if (pid === null) return;
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    /* already gone */
  }
}

function linuxForceQuit(): void {
  for (const pid of linuxMatchingPids()) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* already gone */
    }
  }
}

function mdfindClaudeApp(): string | null {
  try {
    const out = run(`mdfind "kMDItemCFBundleIdentifier == '${CLAUDE_BUNDLE_ID}'"`);
    const first = out.split('\n').map(l => l.trim()).find(Boolean);
    return first && existsSync(first) ? first : null;
  } catch {
    return null;
  }
}

export function findClaudeApp(): string | null {
  if (process.platform === 'darwin') {
    for (const path of darwinAppCandidates()) {
      if (existsSync(path)) return path;
    }
    return mdfindClaudeApp();
  }
  if (process.platform === 'win32') {
    for (const path of winClaudeExeCandidates()) {
      try {
        if (existsSync(path) && statSync(path).isFile()) return path;
      } catch { /* ignore */ }
    }
    try {
      const appId = runPowerShell(
        "(Get-StartApps Claude | Where-Object { $_.Name -eq 'Claude' -or $_.Name -like 'Claude*' } | Select-Object -First 1 -ExpandProperty AppID)",
      );
      if (appId) return `shell:AppsFolder\\${appId}`;
    } catch { /* ignore */ }
  }
  if (process.platform === 'linux') {
    for (const path of linuxClaudeCandidates()) {
      try {
        if (existsSync(path)) return path;
      } catch { /* ignore */ }
    }
    return linuxWhichClaude();
  }
  return null;
}

function darwinIsRunning(): boolean {
  try {
    const out = run(`osascript -e 'tell application "System Events" to exists process "Claude"'`);
    return out.toLowerCase() === 'true';
  } catch {
    return false;
  }
}

function winMatchingPids(): number[] {
  try {
    const script = `$current = ${process.pid}; Get-CimInstance Win32_Process -Filter "Name = 'Claude.exe' OR Name = 'claude.exe'" | Where-Object { $_.ProcessId -ne $current } | Select-Object -ExpandProperty ProcessId`;
    const out = runPowerShell(script);
    return out.split(/\s+/).map(s => Number.parseInt(s, 10)).filter(n => Number.isFinite(n) && n > 0);
  } catch {
    return [];
  }
}

function winHasWindow(): boolean {
  try {
    const out = runPowerShell(
      "(Get-Process Claude -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1).Id",
    );
    return out.length > 0 && Number.isFinite(Number.parseInt(out, 10));
  } catch {
    return false;
  }
}

export function isClaudeAppRunning(): boolean {
  if (process.platform === 'darwin') return darwinIsRunning();
  if (process.platform === 'win32') return winMatchingPids().length > 0 || winHasWindow();
  if (process.platform === 'linux') return linuxMatchingPids().length > 0;
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForQuit(timeoutMs: number, signal?: AbortSignal): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) return false;
    // Check actual process existence, not window visibility — apps that
    // minimize to the tray on close clear their window handle immediately
    // while staying alive, which would make this return early with the
    // old process (and its old config) still running.
    if (process.platform === 'win32') {
      if (winMatchingPids().length === 0) return true;
    } else if (process.platform === 'linux') {
      if (linuxMatchingPids().length === 0) return true;
    } else if (!darwinIsRunning()) {
      return true;
    }
    await sleep(200);
  }
  if (signal?.aborted) return false;
  if (process.platform === 'win32') return winMatchingPids().length === 0;
  if (process.platform === 'linux') return linuxMatchingPids().length === 0;
  return !darwinIsRunning();
}

function openClaudeAppAt(path: string): void {
  if (process.platform === 'darwin') {
    if (path.endsWith('.app')) {
      execSync(`open ${JSON.stringify(path)}`, { stdio: 'inherit' });
    } else {
      execSync(`open -b ${CLAUDE_BUNDLE_ID}`, { stdio: 'inherit' });
    }
    return;
  }
  if (process.platform === 'win32') {
    if (path.startsWith('shell:AppsFolder\\')) {
      // cmd /c start avoids PowerShell backslash double-escaping issues with shell: URIs
      spawn('cmd.exe', ['/c', 'start', '', path], { stdio: 'ignore', detached: true }).unref();
    } else {
      runPowerShell(`Start-Process -FilePath '${path.replace(/'/g, "''")}'`);
    }
    return;
  }
  if (process.platform === 'linux') {
    // No userData override — the app must resolve its default ~/.config/Claude so
    // the 3P config at ~/.config/Claude-3p (getPath('userData') + "-3p") is picked up.
    // Launch directly in the X11 server that owns the current terminal.
    spawn(path, [], { stdio: 'ignore', detached: true, env: linuxLaunchEnv() }).unref();
  }
}

export function openClaudeApp(): void {
  const path = findClaudeApp();
  if (!path) {
    throw new Error(
      'Claude Desktop App not found. Please install it first.',
    );
  }
  openClaudeAppAt(path);
}

function darwinQuit(): void {
  try {
    execSync('osascript -e \'tell application "Claude" to quit\'', { stdio: 'pipe' });
  } catch {
    execSync(`osascript -e 'tell application id "${CLAUDE_BUNDLE_ID}" to quit'`, { stdio: 'pipe' });
  }
}

function winQuitGraceful(): void {
  runPowerShell(
    'Get-Process Claude -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [void]$_.CloseMainWindow() }',
  );
}

export function quitClaudeAppGracefully(): void {
  if (process.platform === 'darwin') darwinQuit();
  else if (process.platform === 'win32') winQuitGraceful();
  else if (process.platform === 'linux') linuxQuit();
}

function winForceQuit(): void {
  const pids = winMatchingPids();
  if (pids.length === 0) return;
  runPowerShell(`Stop-Process -Id ${pids.join(',')} -Force -ErrorAction SilentlyContinue`);
}

export async function launchOrRestartClaudeApp(
  prompt = 'Restart Claude Desktop to apply relay-ai settings?',
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) return;
  const appPath = findClaudeApp();
  if (!isClaudeAppRunning()) {
    if (!appPath) {
      throw new Error('Claude Desktop App not found. Please install it first.');
    }
    openClaudeAppAt(appPath);
    return;
  }

  // Linux desktop apps can remain alive in the tray after their main window
  // is closed. A second-instance launch does not reliably restore a visible
  // window, and Relay must reload its temporary config, so restart Linux
  // Claude deterministically.
  if (process.platform === 'linux') {
    p.log.info('Restarting Claude Desktop to apply relay-ai settings...');
    linuxQuit();
  } else {
    const restart = await p.confirm({ message: prompt, initialValue: true });
    if (signal?.aborted) return;
    if (p.isCancel(restart) || !restart) {
      p.log.info('Quit and reopen Claude Desktop when you are ready for the new model to take effect.');
      return;
    }

    if (process.platform === 'darwin') darwinQuit();
    else if (process.platform === 'win32') winQuitGraceful();
  }

  if (!(await waitForQuit(5000, signal))) {
    if (signal?.aborted) return;
    if (process.platform === 'win32') winForceQuit();
    else if (process.platform === 'linux') linuxForceQuit();
    await waitForQuit(5000, signal);
  }

  if (signal?.aborted) return;
  if (appPath) openClaudeAppAt(appPath);
  else openClaudeApp();
}

// Find, open, quit, and restart the ChatGPT desktop app / Codex mode (macOS + Windows + Linux).
import { execFileSync, execSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, posix, win32 as winPath } from 'node:path';
import * as p from '@clack/prompts';
import { linuxLaunchEnv } from '../linux-display.js';

const CODEX_BUNDLE_ID = 'com.openai.codex';
// OpenAI merged the Codex desktop app into the ChatGPT desktop app (2026-07-09).
// The bundle id is unchanged, but the app is now named "ChatGPT" on disk and
// as a running process. Check both names — some users may still be on the
// pre-merge "Codex" build until they update.
const DARWIN_APP_NAMES = ['ChatGPT', 'Codex'];
// The Windows Store package kept the OpenAI.Codex name after the rename.
const WIN_APP_NAMES = ['ChatGPT', 'Codex'];

export function codexAppSupported(platform: NodeJS.Platform = process.platform): void {
  if (platform !== 'darwin' && platform !== 'win32' && platform !== 'linux') {
    throw new Error('Codex App launch is supported on macOS, Windows, and Linux.');
  }
}

function run(cmd: string, encoding: BufferEncoding = 'utf8'): string {
  return execSync(cmd, { encoding, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

function runPowerShell(script: string): string {
  return run(`powershell.exe -NoProfile -Command ${JSON.stringify(script)}`);
}

function darwinAppCandidates(): string[] {
  return DARWIN_APP_NAMES.flatMap(name => [
    `/Applications/${name}.app`,
    join(homedir(), 'Applications', `${name}.app`),
  ]);
}

export function linuxCodexAppCandidates(home = homedir()): string[] {
  return [
    '/usr/bin/chatgpt',
    '/usr/lib/chatgpt/ChatGPT',
    '/opt/chatgpt/ChatGPT',
    '/usr/local/lib/chatgpt/ChatGPT',
    posix.join(home, '.local', 'bin', 'chatgpt'),
    posix.join(home, '.local', 'share', 'chatgpt', 'ChatGPT'),
  ];
}

export function linuxEmbeddedCodexCandidates(appPath: string): string[] {
  const resolvedPath = (() => {
    try { return realpathSync(appPath); } catch { return appPath; }
  })();
  return [...new Set([
    posix.join(posix.dirname(resolvedPath), 'resources', 'codex'),
    posix.join(posix.dirname(appPath), 'resources', 'codex'),
  ])];
}

function winLocalAppData(): string {
  return process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local');
}

export function windowsEmbeddedCodexCandidates(
  appPath: string | null,
  packageInstallLocations: readonly string[],
): string[] {
  const candidates: string[] = [];
  if (appPath && !appPath.startsWith('shell:AppsFolder\\')) {
    const appDir = winPath.dirname(appPath);
    candidates.push(
      winPath.join(appDir, 'resources', 'codex.exe'),
      winPath.join(appDir, 'app', 'resources', 'codex.exe'),
    );
  }
  for (const installLocation of packageInstallLocations) {
    if (!installLocation.trim()) continue;
    candidates.push(
      winPath.join(installLocation, 'app', 'resources', 'codex.exe'),
      winPath.join(installLocation, 'resources', 'codex.exe'),
    );
  }
  return [...new Set(candidates)];
}

export function windowsEmbeddedCodexCachePath(
  sourcePath: string,
  home = homedir(),
): string | null {
  const normalized = sourcePath.replaceAll('/', '\\');
  const match = normalized.match(/\\WindowsApps\\([^\\]+)\\/i);
  if (!match) return null;
  const packageDirectory = match[1]!.replace(/[^a-zA-Z0-9._-]/g, '_');
  return winPath.join(home, '.relay-ai', 'codex', 'embedded-runtime', packageDirectory, 'codex.exe');
}

function executableWindowsEmbeddedCodexPath(sourcePath: string): string | null {
  const cachePath = windowsEmbeddedCodexCachePath(sourcePath);
  if (!cachePath) return sourcePath;
  try {
    const sourceSize = statSync(sourcePath).size;
    if (existsSync(cachePath) && statSync(cachePath).size === sourceSize) return cachePath;
    mkdirSync(winPath.dirname(cachePath), { recursive: true });
    copyFileSync(sourcePath, cachePath);
    return statSync(cachePath).size === sourceSize ? cachePath : null;
  } catch {
    return null;
  }
}

function winCodexPackageInstallLocations(): string[] {
  try {
    const out = runPowerShell(
      "Get-AppxPackage -Name 'OpenAI.Codex' | Sort-Object Version -Descending | Select-Object -ExpandProperty InstallLocation",
    );
    return out.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

/** A Start menu shortcut cannot inherit the private pipes needed for a mixed launch. */
export function windowsMainExecutableCandidates(
  appPath: string,
  packageInstallLocations?: readonly string[],
): string[] {
  if (!appPath.startsWith('shell:AppsFolder\\')) return [appPath];
  if (!appPath.startsWith('shell:AppsFolder\\OpenAI.Codex_')) return [];
  return (packageInstallLocations ?? winCodexPackageInstallLocations()).flatMap(root =>
    WIN_APP_NAMES.map(name => winPath.join(root, 'app', `${name}.exe`)),
  );
}

function winCodexExeCandidates(): string[] {
  const local = winLocalAppData();
  const bases = WIN_APP_NAMES.flatMap(name => [
    join(local, 'Programs', name),
    join(local, 'Programs', `OpenAI ${name}`),
    join(local, name),
    join(local, `OpenAI ${name}`),
    join(local, 'OpenAI', name),
  ]);
  bases.push(join(local, 'openai-codex-electron'), join(local, 'openai-chatgpt-electron'));
  const out: string[] = [];
  for (const base of bases) {
    for (const name of WIN_APP_NAMES) {
      out.push(join(base, `${name}.exe`));
    }
    try {
      if (existsSync(base)) {
        for (const dir of readdirSync(base)) {
          if (dir.startsWith('app-')) {
            for (const name of WIN_APP_NAMES) {
              out.push(join(base, dir, `${name}.exe`));
            }
          }
        }
      }
    } catch { /* ignore */ }
  }
  return out;
}

function mdfindCodexApp(): string | null {
  try {
    const out = run(`mdfind "kMDItemCFBundleIdentifier == '${CODEX_BUNDLE_ID}'"`);
    const first = out.split('\n').map(l => l.trim()).find(Boolean);
    return first && existsSync(first) ? first : null;
  } catch {
    return null;
  }
}

export function findCodexApp(platform: NodeJS.Platform = process.platform): string | null {
  if (platform === 'darwin') {
    for (const path of darwinAppCandidates()) {
      if (existsSync(path)) return path;
    }
    return mdfindCodexApp();
  }
  if (platform === 'win32') {
    for (const path of winCodexExeCandidates()) {
      try {
        if (existsSync(path) && statSync(path).isFile()) return path;
      } catch { /* ignore */ }
    }
    try {
      const nameFilter = WIN_APP_NAMES
        .map(name => `$_.Name -eq '${name}' -or $_.Name -like '${name}*'`)
        .join(' -or ');
      const appId = runPowerShell(
        `(Get-StartApps | Where-Object { ${nameFilter} } | Select-Object -First 1 -ExpandProperty AppID)`,
      );
      if (appId) return `shell:AppsFolder\\${appId}`;
    } catch { /* ignore */ }
  }
  if (platform === 'linux') {
    return linuxCodexAppCandidates().find(path => existsSync(path)) ?? null;
  }
  return null;
}

/** Exact embedded Codex runtime used by ChatGPT Desktop. */
export function findEmbeddedCodexBinary(
  platform: NodeJS.Platform = process.platform,
  appPath: string | null = findCodexApp(platform),
): string | null {
  if (platform === 'darwin') {
    if (!appPath) return null;
    return [
      join(appPath, 'Contents', 'Resources', 'codex-cli', 'bin', 'codex'),
      join(appPath, 'Contents', 'Resources', 'codex'),
    ].find(binary => existsSync(binary)) ?? null;
  }
  if (platform === 'linux') {
    if (!appPath) return null;
    return linuxEmbeddedCodexCandidates(appPath).find(path => existsSync(path)) ?? null;
  }
  if (platform === 'win32') {
    const sourcePath = windowsEmbeddedCodexCandidates(appPath, winCodexPackageInstallLocations())
      .find(path => {
        try { return existsSync(path) && statSync(path).isFile(); } catch { return false; }
      });
    return sourcePath ? executableWindowsEmbeddedCodexPath(sourcePath) : null;
  }
  return null;
}

function darwinIsRunning(): boolean {
  // Match the app's own executable. Asking System Events for a process named "ChatGPT" also
  // matches macOS helpers labelled "… (ChatGPT)" (e.g. ThemeWidgetControlViewService) that
  // outlive the app, which made Relay refuse to restore config after a clean quit.
  if (findCodexApp('darwin')) return darwinMatchingPids().length > 0;
  return DARWIN_APP_NAMES.some(name => {
    try {
      const out = run(`osascript -e 'tell application "System Events" to exists process "${name}"'`);
      return out.toLowerCase() === 'true';
    } catch {
      return false;
    }
  });
}

function pgrepExact(names: readonly string[]): number[] {
  const pids = new Set<number>();
  for (const name of names) {
    try {
      for (const raw of run(`pgrep -x ${JSON.stringify(name)}`).split(/\s+/)) {
        const pid = Number.parseInt(raw, 10);
        if (Number.isFinite(pid) && pid > 0 && pid !== process.pid) pids.add(pid);
      }
    } catch { /* process name is not running */ }
  }
  return [...pids];
}

export function darwinMainExecutableCandidates(appPath: string): string[] {
  return DARWIN_APP_NAMES.map(name => posix.join(appPath, 'Contents', 'MacOS', name));
}

export function darwinMainPidsFromProcessList(
  processList: string,
  commands: readonly string[],
  currentPid = process.pid,
): number[] {
  const pids = new Set<number>();
  for (const line of processList.split('\n')) {
    const match = line.match(/^\s*(\d+)\s+(.+?)\s*$/);
    if (!match) continue;
    const pid = Number.parseInt(match[1]!, 10);
    const command = match[2]!;
    if (
      Number.isFinite(pid)
      && pid > 0
      && pid !== currentPid
      && commands.some(candidate => command === candidate || command.startsWith(`${candidate} `))
    ) {
      pids.add(pid);
    }
  }
  return [...pids];
}

function darwinMatchingPids(): number[] {
  const appPath = findCodexApp('darwin');
  if (!appPath) return [];
  try {
    const processList = execFileSync('ps', ['-axo', 'pid=,command='], {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return darwinMainPidsFromProcessList(
      processList,
      darwinMainExecutableCandidates(appPath),
    );
  } catch {
    return [];
  }
}

function linuxIsRunning(): boolean {
  for (const name of ['ChatGPT', 'chatgpt']) {
    try {
      if (run(`pgrep -x ${name}`)) return true;
    } catch { /* app is not running */ }
  }
  return false;
}

function linuxMatchingPids(): number[] {
  return pgrepExact(['ChatGPT', 'chatgpt']);
}

function winMatchingPids(): number[] {
  try {
    const nameFilter = WIN_APP_NAMES.map(name => `Name = '${name}.exe'`).join(' OR ');
    // Exclude Electron subprocess helpers (renderer/gpu, tagged with --type=)
    // for each app's main process; 'codex.exe' (lowercase) is the embedded
    // CLI engine, kept as its own case since it isn't part of the rename.
    const mainProcessFilter = WIN_APP_NAMES
      .map(name => `(($_.Name -ieq '${name}.exe') -and (($null -eq $_.CommandLine) -or ($_.CommandLine -notlike '* --type=*')))`)
      .join(' -or ');
    const script = `$current = ${process.pid}; Get-CimInstance Win32_Process -Filter "${nameFilter} OR Name = 'codex.exe'" | Where-Object { $_.ProcessId -ne $current -and (${mainProcessFilter} -or (($_.Name -ieq 'codex.exe') -and ($_.CommandLine -like '*app-server*'))) } | Select-Object -ExpandProperty ProcessId`;
    const out = runPowerShell(script);
    return out.split(/\s+/).map(s => Number.parseInt(s, 10)).filter(n => Number.isFinite(n) && n > 0);
  } catch {
    return [];
  }
}

function winHasWindow(): boolean {
  try {
    const nameFilter = WIN_APP_NAMES.map(name => `'${name}'`).join(',');
    const out = runPowerShell(
      `(Get-Process ${nameFilter} -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1).Id`,
    );
    return out.length > 0 && Number.isFinite(Number.parseInt(out, 10));
  } catch {
    return false;
  }
}

export function isCodexAppRunning(): boolean {
  if (process.platform === 'darwin') return darwinIsRunning();
  if (process.platform === 'win32') return winMatchingPids().length > 0 || winHasWindow();
  if (process.platform === 'linux') return linuxIsRunning();
  return false;
}

export function codexAppMainPids(platform: NodeJS.Platform = process.platform): number[] {
  if (platform === 'darwin') return darwinMatchingPids();
  if (platform === 'win32') return winMatchingPids();
  if (platform === 'linux') return linuxMatchingPids();
  return [];
}

function pidIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function waitForOriginalCodexPids(
  originalPids: readonly number[],
  timeoutMs: number,
  alive: (pid: number) => boolean = pidIsAlive,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (originalPids.every(pid => !alive(pid))) return true;
    await sleep(200);
  }
  return originalPids.every(pid => !alive(pid));
}

// Shutdown waits as long as a restart does: a 5 s cap on macOS fails a normal
// graceful quit while a Codex task is still settling.
export async function waitForCodexAppQuit(timeoutMs = gracefulQuitTimeoutMs(process.platform)): Promise<boolean> {
  const originalPids = codexAppMainPids();
  if (originalPids.length > 0) {
    const exited = await waitForOriginalCodexPids(originalPids, timeoutMs);
    return exited && !isCodexAppRunning();
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isCodexAppRunning()) return true;
    await sleep(200);
  }
  return !isCodexAppRunning();
}

function openCodexAppAt(path: string): void {
  if (process.platform === 'darwin') {
    if (path.endsWith('.app')) {
      execSync(`open ${JSON.stringify(path)}`, { stdio: 'inherit' });
    } else {
      execSync(`open -b ${CODEX_BUNDLE_ID}`, { stdio: 'inherit' });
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
    // Launch directly in the X11 server that owns the current terminal.
    spawn(path, [], { stdio: 'ignore', detached: true, env: linuxLaunchEnv() }).unref();
  }
}

export function openCodexApp(): void {
  const path = findCodexApp();
  if (!path) {
    throw new Error(
      'ChatGPT Desktop app not found. Install from https://developers.openai.com/codex/app then run relay-ai codex-app again.',
    );
  }
  openCodexAppAt(path);
}

export function darwinQuitAppleScript(): string {
  // The product name changed from Codex to ChatGPT while the bundle id stayed
  // stable. Addressing the obsolete name can return success without signaling
  // the running ChatGPT process, so always target the bundle identifier.
  return `tell application id "${CODEX_BUNDLE_ID}" to quit`;
}

function darwinQuit(): void {
  execFileSync('osascript', ['-e', darwinQuitAppleScript()], { stdio: 'pipe' });
}

function winQuitGraceful(): void {
  const nameFilter = WIN_APP_NAMES.map(name => `'${name}'`).join(',');
  runPowerShell(
    `Get-Process ${nameFilter} -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [void]$_.CloseMainWindow() }`,
  );
}

function linuxQuitGraceful(): void {
  for (const name of ['ChatGPT', 'chatgpt']) {
    try {
      execSync(`pkill -TERM -x ${name}`, { stdio: 'ignore' });
      return;
    } catch { /* process name is not running */ }
  }
}

export function quitCodexAppGracefully(): void {
  if (process.platform === 'darwin') darwinQuit();
  else if (process.platform === 'win32') winQuitGraceful();
  else if (process.platform === 'linux') linuxQuitGraceful();
}

function winForceQuit(pids = winMatchingPids()): void {
  if (pids.length === 0) return;
  runPowerShell(`Stop-Process -Id ${pids.join(',')} -Force -ErrorAction SilentlyContinue`);
}

/** Escalate a stuck Windows Electron process during Ctrl+C cleanup. */
export function forceQuitCodexApp(): void {
  if (process.platform === 'win32') winForceQuit();
}

export function restartTimeoutAction(platform: NodeJS.Platform): 'force-quit' | 'fail-closed' {
  return platform === 'win32' ? 'force-quit' : 'fail-closed';
}

export function gracefulQuitTimeoutMs(platform: NodeJS.Platform): number {
  // ChatGPT for macOS waits for active Codex task plumbing to settle before
  // terminating. Five seconds races that normal graceful path on a live task.
  return platform === 'darwin' ? 30_000 : 5_000;
}

export async function launchOrRestartCodexApp(
  prompt = 'Restart ChatGPT Desktop to apply relay-ai settings?',
  assumeYes = false,
  openAt: (path: string) => void = openCodexAppAt,
): Promise<void> {
  const appPath = findCodexApp();
  const originalPids = codexAppMainPids();
  if (!isCodexAppRunning()) {
    if (!appPath) {
      throw new Error(
        'ChatGPT Desktop app not found. Install from https://developers.openai.com/codex/app then run relay-ai codex-app again.',
      );
    }
    openAt(appPath);
    return;
  }
  if (originalPids.length === 0) {
    throw new Error('ChatGPT Desktop is running but Relay could not identify its main process; refusing an unsafe restart.');
  }

  // Linux desktop apps can remain alive in the tray after their main window
  // is closed. A second-instance launch does not reliably restore a visible
  // window, and Relay must reload its temporary config, so restart Linux
  // ChatGPT deterministically.
  if (process.platform === 'linux') {
    p.log.info('Restarting ChatGPT Desktop to apply relay-ai settings...');
    linuxQuitGraceful();
  } else if (assumeYes) {
    if (process.platform === 'darwin') darwinQuit();
    else if (process.platform === 'win32') winQuitGraceful();
  } else {
    const restart = await p.confirm({ message: prompt, initialValue: true });
    if (p.isCancel(restart) || !restart) {
      p.log.info('Quit and reopen ChatGPT Desktop when you are ready for the new model to take effect.');
      return;
    }

    if (process.platform === 'darwin') darwinQuit();
    else if (process.platform === 'win32') winQuitGraceful();
  }

  const gracefulTimeout = gracefulQuitTimeoutMs(process.platform);
  if (!(await waitForOriginalCodexPids(originalPids, gracefulTimeout))) {
    if (restartTimeoutAction(process.platform) === 'force-quit') {
      winForceQuit(originalPids);
      if (!(await waitForOriginalCodexPids(originalPids, 5000))) {
        throw new Error('ChatGPT Desktop did not exit after its force-quit timeout; refusing to launch a duplicate process.');
      }
    } else {
      throw new Error('ChatGPT Desktop did not exit after graceful shutdown; refusing to relaunch or force-quit it.');
    }
  }

  // A login item or app supervisor may relaunch ChatGPT immediately after the
  // original PID exits. That replacement already loaded Relay's validated
  // temporary config, so keep the proxy alive and never open a duplicate.
  if (isCodexAppRunning()) return;

  if (appPath) openAt(appPath);
  else openCodexApp();
}

export function codexAppInstallHint(): string {
  return 'Install the ChatGPT desktop app (Codex mode) for macOS, Windows, or Linux: https://developers.openai.com/codex/app';
}

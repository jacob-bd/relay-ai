import { chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function getClaudeDesktopHome(): string {
  if (process.platform === 'win32') {
    return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Claude-3p');
  }
  if (process.platform === 'linux') {
    // Electron's userData on Linux is $XDG_CONFIG_HOME (or ~/.config) + productName.
    // Claude Desktop's Third-Party (3P) inference config lives at that path + "-3p".
    return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'Claude-3p');
  }
  return join(homedir(), 'Library', 'Application Support', 'Claude-3p');
}

export function getConfigLibraryPath(): string {
  return join(getClaudeDesktopHome(), 'configLibrary');
}

/** Edit the real file when the user keeps their settings elsewhere through a symlink. */
function followLink(path: string): string {
  try { return lstatSync(path).isSymbolicLink() ? realpathSync(path) : path; } catch { return path; }
}

export function getMetaJsonPath(): string {
  return followLink(join(getConfigLibraryPath(), '_meta.json'));
}

export function getClaudeDesktopConfigJsonPath(): string {
  return followLink(join(getClaudeDesktopHome(), 'claude_desktop_config.json'));
}

/**
 * Claude Desktop refuses third-party mode when its 3P `claude_desktop_config.json`
 * pins `deploymentMode: "1p"` — the applied gateway config in `configLibrary/` is
 * then read but ignored (verified by decompiling Claude Desktop 1.52386.3: the 3P
 * gate reads this key from `userData-3p/claude_desktop_config.json` and short-circuits
 * to first-party when it is `"1p"`). The app writes that pin itself whenever the user
 * signs back into claude.ai, so a working relay session can silently stop routing:
 * the app launches, never contacts the proxy, and no model from the catalog appears.
 * Relay sets it to `"3p"` for the session and restores the prior value on cleanup.
 */
export type DeploymentMode = '3p' | '1p';

// Only a genuinely missing file can be initialized. JSON parse errors may
// include fragments of user settings, so never surface the original error.
function readJsonObject(path: string): Record<string, unknown> | null {
  try {
    const file = lstatSync(path, { throwIfNoEntry: false });
    if (!file) return null;
    if (file.isFile()) {
      const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)));
      if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
    }
  } catch { /* report a safe filename only */ }
  throw new Error(`Cannot read Claude Desktop ${basename(path)}.`);
}

// Publish a complete file in one rename. Never replace a symlink, widen
// permissions on an existing file, or leave a partial file on a failed write.
function writeJson(path: string, value: object): void {
  const temporary = `${path}.tmp.${randomUUID()}`;
  try {
    mkdirSync(dirname(path), { recursive: true });
    const file = lstatSync(path, { throwIfNoEntry: false });
    if (file && !file.isFile()) throw new Error();
    writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    if (file) chmodSync(temporary, file.mode & 0o777);
    renameSync(temporary, path);
  } catch {
    try { rmSync(temporary, { force: true }); } catch { /* best effort */ }
    throw new Error(`Cannot write Claude Desktop ${basename(path)}.`);
  }
}

function deploymentMode(config: Record<string, unknown>): DeploymentMode | null {
  const mode = config.deploymentMode;
  if (mode == null) return null;
  if (mode === '3p' || mode === '1p') return mode;
  throw new Error('Cannot read Claude Desktop claude_desktop_config.json.');
}

export function readDeploymentMode(): DeploymentMode | null {
  return deploymentMode(readJsonObject(getClaudeDesktopConfigJsonPath()) ?? {});
}

/**
 * Force third-party mode and return the previous value so it can be restored
 * (`null` = the key was absent, which the app treats as "not pinned" and allows
 * 3P). Returns `undefined` when nothing had to change.
 */
export function applyDeploymentMode3p(expected?: DeploymentMode | null): { previous: DeploymentMode | null } | undefined {
  const path = getClaudeDesktopConfigJsonPath();
  const config = readJsonObject(path) ?? {};
  const previous = deploymentMode(config);
  if (expected !== undefined && expected !== previous) {
    throw new Error('Claude Desktop deployment mode changed during launch. Try again.');
  }
  if (previous === '3p') return undefined;
  config['deploymentMode'] = '3p';
  writeJson(path, config);
  return { previous };
}

/** Put `deploymentMode` back, preserving any other key the app wrote meanwhile. */
export function restoreDeploymentMode(previous: DeploymentMode | null): void {
  const path = getClaudeDesktopConfigJsonPath();
  const config = readJsonObject(path) ?? {};
  if (deploymentMode(config) !== '3p') return;
  if (previous === null) delete config['deploymentMode'];
  else config['deploymentMode'] = previous;
  writeJson(path, config);
}

export interface MetaJson {
  appliedId: string;
  entries: { id: string; name: string }[];
}

export function readMetaJson(path = getMetaJsonPath()): MetaJson | null {
  const meta = readJsonObject(path) as Partial<MetaJson> | null;
  if (!meta) return null;
  meta.appliedId ??= ''; // No profile applied.
  if (
    typeof meta.appliedId !== 'string' || !Array.isArray(meta.entries)
    || !meta.entries.every(entry => typeof entry?.id === 'string' && typeof entry?.name === 'string')
  ) throw new Error(`Cannot read Claude Desktop ${basename(path)}.`);
  return meta as MetaJson;
}

export function writeMetaJson(meta: MetaJson): void {
  writeJson(getMetaJsonPath(), meta);
}

export function buildRelayAiConfig(proxyPort: number) {
  return {
    inferenceProvider: 'gateway',
    inferenceGatewayBaseUrl: `http://127.0.0.1:${proxyPort}/anthropic`,
    inferenceGatewayApiKey: 'dummy',
    inferenceGatewayAuthScheme: 'bearer',
    coworkEgressAllowedHosts: ['*'],
  };
}

export function writeRelayAiConfig(proxyPort: number, uuid = randomUUID()): string {
  const meta = readMetaJson() ?? { appliedId: '', entries: [] };
  const configPath = join(getConfigLibraryPath(), `${uuid}.json`);
  meta.appliedId = uuid;
  meta.entries.push({ id: uuid, name: 'Relay AI Gateway' });
  writeJson(configPath, buildRelayAiConfig(proxyPort));
  try {
    writeMetaJson(meta);
  } catch (error) {
    // The atomic metadata update failed, so Desktop cannot reference this file.
    try { rmSync(configPath, { force: true }); } catch { /* best effort */ }
    throw error;
  }
  return uuid;
}

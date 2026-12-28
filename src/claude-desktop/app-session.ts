import {
  constants,
  copyFileSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  applyDeploymentMode3p,
  buildRelayAiConfig,
  getClaudeDesktopHome,
  getMetaJsonPath,
  getConfigLibraryPath,
  readDeploymentMode,
  readMetaJson,
  restoreDeploymentMode,
  writeMetaJson,
  writeRelayAiConfig,
  type DeploymentMode,
  type MetaJson,
} from './app-config.js';

export interface ClaudeSessionLock {
  pid: number;
  startedAt: string;
  uuid: string;
  proxyPort: number;
  /**
   * `deploymentMode` as it was before this session forced `"3p"`, so cleanup
   * (and `--restore` after a crash) can put the user's own value back.
   * Absent when the session did not have to change it.
   */
  previousDeploymentMode?: DeploymentMode | null;
}

export function getSessionLockPath(): string {
  return join(getClaudeDesktopHome(), '.relay-ai.lock');
}

type SessionLockState =
  | { status: 'missing' }
  | { status: 'corrupt' }
  | { status: 'blocked' }
  | { status: 'valid'; lock: ClaudeSessionLock };

const sessionIdPattern = /^[a-z0-9-]+$/i;
const gatewayName = 'Relay AI Gateway';
// If another launcher takes over, its lock cannot identify our orphan's port.
let launchedGateway: {
  uuid: string;
  proxyPort: number;
  backupVersion: ReturnType<typeof desktopFileVersion>;
} | undefined;

function inspectSessionLock(): SessionLockState {
  let text: string;
  try { text = readFileSync(getSessionLockPath(), 'utf8'); }
  catch (error) {
    return { status: (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'blocked' };
  }
  try {
    const parsed = JSON.parse(text) as ClaudeSessionLock;
    if (!parsed || typeof parsed !== 'object') return { status: 'corrupt' };
    if (
      typeof parsed.pid === 'number'
      && typeof parsed.startedAt === 'string'
      && typeof parsed.uuid === 'string' && sessionIdPattern.test(parsed.uuid)
      && typeof parsed.proxyPort === 'number'
    ) {
      const mode = parsed.previousDeploymentMode;
      if (mode != null && mode !== '1p' && mode !== '3p') return { status: 'blocked' };
      return { status: 'valid', lock: parsed };
    }
    // Even an incomplete lock can hold the only record of an unpinned mode (null).
    if (Object.hasOwn(parsed, 'previousDeploymentMode') || (typeof parsed.pid === 'number' && isProcessAlive(parsed.pid))) {
      return { status: 'blocked' };
    }
  } catch { /* ignore */ }
  return { status: 'corrupt' };
}

export function readSessionLock(): ClaudeSessionLock | null {
  const state = inspectSessionLock();
  return state.status === 'valid' ? state.lock : null;
}

// An exclusive hard link publishes a complete file without replacing another
// launch's lock or backup, even if the other launch won after our first check.
function publishExclusive(path: string, prepare: (temp: string) => void): void {
  const temp = `${path}.tmp.${randomUUID()}`;
  try {
    prepare(temp);
    linkSync(temp, path);
  } finally {
    try { rmSync(temp, { force: true }); } catch { /* best effort */ }
  }
}

export function writeSessionLock(lock: ClaudeSessionLock): void {
  const path = getSessionLockPath();
  try {
    mkdirSync(dirname(path), { recursive: true });
    publishExclusive(path, temp => {
      writeFileSync(temp, `${JSON.stringify(lock, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error('Another claude-app session acquired the lock. Stop it before launching again.');
    }
    throw new Error('Cannot write the Claude Desktop session lock.');
  }
}

/** Claim the session before changing any Desktop files, including the backup. */
export function startSession(proxyPort: number, startedAt: string): ClaudeSessionLock {
  const previous = readDeploymentMode();
  readMetaJson(); // Validate before creating any recovery state.
  if (readMetaJson(`${getMetaJsonPath()}.bak`)) {
    throw new Error('A Claude Desktop backup already exists. Run relay-ai claude-app --restore first.');
  }
  const uuid = randomUUID();
  const lock = {
    pid: process.pid, startedAt, uuid, proxyPort,
    ...(previous !== '3p' ? { previousDeploymentMode: previous } : {}),
  };
  writeSessionLock(lock);
  try {
    // A previous owner may have restored its mode between the snapshot and
    // our exclusive link. Revalidate before any edit, including the backup.
    applyDeploymentMode3p(previous);
  } catch (error) {
    if (readSessionLock()?.uuid === uuid) removeSessionLock();
    throw error;
  }
  try {
    const backupVersion = createMetaBackup();
    writeRelayAiConfig(proxyPort, uuid);
    launchedGateway = { uuid, proxyPort, backupVersion };
    return lock;
  } catch (error) {
    cleanupSession(uuid);
    throw error;
  }
}

export function isProcessAlive(pid: number): boolean {
  if (pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export function backupMetaJson(): void {
  createMetaBackup();
}

function createMetaBackup() {
  const metaPath = getMetaJsonPath();
  const backupPath = `${metaPath}.bak`;
  if (readMetaJson() && !existsSync(backupPath)) {
    try {
      publishExclusive(backupPath, temp => copyFileSync(metaPath, temp, constants.COPYFILE_EXCL));
      return desktopFileVersion(backupPath);
    } catch {
      throw new Error('Cannot back up Claude Desktop _meta.json.');
    }
  }
}

// Without a usable lock, only undo the exact change writeRelayAiConfig makes.
// The inferred id is never used to read or remove a profile file.
function onlyGatewayAdded(backup: MetaJson, current: MetaJson): boolean {
  const id = current.appliedId;
  return sessionIdPattern.test(id) && id !== backup.appliedId
    && !backup.entries.some(entry => entry.id === id)
    && isDeepStrictEqual(current, {
      ...backup, appliedId: id, entries: [...backup.entries, { id, name: gatewayName }],
    });
}

function desktopFileVersion(path: string) {
  try {
    const file = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    if (!file) return undefined;
    if (file.isFile()) return [file.dev, file.ino, file.size, file.mtimeNs, file.ctimeNs];
  } catch { /* Do not expose the user's path. */ }
  throw new Error('Cannot verify the Claude Desktop files.');
}

function verifyDesktopFileVersion(path: string, version: ReturnType<typeof desktopFileVersion>): void {
  if (!isDeepStrictEqual(version, desktopFileVersion(path))) {
    throw new Error('Claude Desktop files changed during recovery.');
  }
}

// Names and backup entries cannot prove that an existing file is still ours.
function verifiedGateway({ uuid, proxyPort }: Pick<ClaudeSessionLock, 'uuid' | 'proxyPort'>) {
  const path = join(getConfigLibraryPath(), `${uuid}.json`);
  const version = desktopFileVersion(path);
  if (!version) return { path, version };
  try {
    const config = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown> | null;
    const expected = buildRelayAiConfig(proxyPort);
    // Desktop encrypts the placeholder key in place soon after it loads the profile.
    const key = config?.inferenceGatewayApiKey;
    if (config && typeof key === 'string' && key.startsWith('__sealed__:')) {
      config.inferenceGatewayApiKey = expected.inferenceGatewayApiKey;
    }
    const { coworkEgressAllowedHosts: _, ...legacy } = expected;
    if (isDeepStrictEqual(config, expected) || isDeepStrictEqual(config, legacy)) return { path, version };
  } catch { /* Never report profile contents. */ }
  throw new Error('Cannot verify the Claude Desktop gateway profile.');
}

// Desktop does not take Relay's lock. Read its latest selection after verifying
// the gateway, then check both files for changes during the ownership check.
function readGatewayAndMeta(owner: SessionLockState, gateway?: Pick<ClaudeSessionLock, 'uuid' | 'proxyPort'>) {
  const profile = gateway && verifiedGateway(gateway);
  const metaPath = getMetaJsonPath();
  const version = desktopFileVersion(metaPath);
  const meta = readMetaJson();
  if (!isDeepStrictEqual(inspectSessionLock(), owner)) throw new Error('Claude Desktop session changed.');
  verifyDesktopFileVersion(metaPath, version);
  if (profile) verifyDesktopFileVersion(profile.path, profile.version);
  return { path: profile?.version ? profile.path : undefined, meta };
}

function sessionUnchanged(lock: ClaudeSessionLock | null): boolean {
  return lock ? isDeepStrictEqual(readSessionLock(), lock) : inspectSessionLock().status === 'missing';
}

export function restoreMetaJson(uuid?: string, expectedLock?: ClaudeSessionLock): void {
  const metaPath = getMetaJsonPath();
  const backupPath = `${metaPath}.bak`;
  const backupVersion = desktopFileVersion(backupPath);
  const backup = backupVersion ? readMetaJson(backupPath) : null;
  const state = inspectSessionLock();
  const lock = state.status === 'valid' ? state.lock : undefined;
  if (state.status === 'blocked' || lock?.uuid !== uuid || (expectedLock && !isDeepStrictEqual(lock, expectedLock))) {
    throw new Error('Claude Desktop session changed.');
  }
  // A generated gateway cannot have existed in the pre-launch backup.
  if (uuid && (backup?.appliedId === uuid || backup?.entries.some(entry => entry.id === uuid))) {
    throw new Error('Claude Desktop session conflicts with an existing profile.');
  }
  const { path, meta: current } = readGatewayAndMeta(state, lock);
  verifyDesktopFileVersion(backupPath, backupVersion);
  if (lock && !path && current?.entries.some(entry => entry.id === uuid && entry.name !== gatewayName)) {
    throw new Error('Cannot verify the Claude Desktop gateway profile.');
  }
  if (!uuid || !current) {
    if (backup && current && !isDeepStrictEqual(current, backup) && !onlyGatewayAdded(backup, current)) {
      throw new Error('Cannot identify the Claude Desktop changes made by Relay.');
    }
    if (backup) renameSync(backupPath, metaPath);
    return;
  }

  // Keep edits made by Desktop. If Relay was the only change, restore the
  // exact backup (or remove the profile list created on a first launch).
  if (current.appliedId === uuid || current.entries.some(entry => entry.id === uuid)) {
    current.entries = current.entries.filter(entry => entry.id !== uuid);
    if (current.appliedId === uuid) {
      const previous = backup?.appliedId ?? '';
      current.appliedId = current.entries.some(entry => entry.id === previous) ? previous : '';
    }
    if (backup && isDeepStrictEqual(current, backup)) {
      renameSync(backupPath, metaPath);
      return;
    }
    if (!backup && isDeepStrictEqual(current, { appliedId: '', entries: [] })) rmSync(metaPath);
    else writeMetaJson(current);
  } else if (backup && !isDeepStrictEqual(current, backup)) {
    // A retry may find the gateway already unlisted and a different backup.
    // Only the launcher can still identify its original backup in this case.
    if (launchedGateway?.uuid !== uuid || !isDeepStrictEqual(launchedGateway.backupVersion, backupVersion)) {
      throw new Error('Cannot verify the Claude Desktop backup.');
    }
  }
  if (lock && sessionUnchanged(lock)) {
    // Desktop may have written a new backup while we saved the edited list.
    verifyDesktopFileVersion(backupPath, backupVersion);
    if (backup) rmSync(backupPath);
  }
}

// Restore independent files even if one fails. Keep the recovery record
// for a retry, and never delete a gateway that may still be referenced.
function restoreOwnedSession(lock: ClaudeSessionLock): boolean {
  if (!sessionUnchanged(lock)) return false;
  const metaRestored = safeCleanupStep('restore _meta.json', () => restoreMetaJson(lock.uuid, lock));
  if (!sessionUnchanged(lock)) return false;
  const modeRestored = safeCleanupStep('restore deploymentMode', () => {
    if ('previousDeploymentMode' in lock) restoreDeploymentMode(lock.previousDeploymentMode ?? null);
  });
  const removed = metaRestored && safeCleanupStep('remove gateway', () => removeRelayAiConfig(lock.uuid, lock));
  return removed && modeRestored && sessionUnchanged(lock) && removeSessionLock();
}

function removeSessionLock(): boolean {
  return safeCleanupStep('remove lock', () => rmSync(getSessionLockPath(), { force: true }));
}

function safeCleanupStep(label: string, fn: () => void): boolean {
  try {
    fn();
    return true;
  } catch {
    console.error(`[claude-app] ${label} failed. Check the Desktop files and retry relay-ai claude-app --restore.`);
    return false;
  }
}

export function removeRelayAiConfig(uuid: string, expectedLock = readSessionLock()): void {
  if (!sessionIdPattern.test(uuid)) throw new Error('Invalid Claude Desktop session id.');
  const gateway = expectedLock?.uuid === uuid ? expectedLock : launchedGateway;
  if (gateway?.uuid !== uuid) return;

  // Desktop may have changed the profile or referenced it again during restore.
  const owner: SessionLockState = expectedLock ? { status: 'valid', lock: expectedLock } : { status: 'missing' };
  const { path, meta } = readGatewayAndMeta(owner, gateway);
  if (!path) return;
  if (meta?.appliedId === uuid || meta?.entries.some(entry => entry.id === uuid)) {
    if (expectedLock?.uuid !== uuid) return;
    throw new Error('Claude Desktop still references the gateway profile.');
  }
  rmSync(path, { force: true });
}

// A successfully read but corrupt record can be reclaimed. An I/O error
// must enter recovery too, where it blocks setup without touching the files.
export function hasStaleSession(): boolean {
  const state = inspectSessionLock();
  if (state.status === 'corrupt' || state.status === 'blocked') return true;
  return state.status === 'valid' && !isProcessAlive(state.lock.pid);
}

export function isConcurrentLiveSession(): boolean {
  const state = inspectSessionLock();
  return state.status === 'valid' && isProcessAlive(state.lock.pid);
}

// True when the on-disk lock belongs to a different, still-running relay-ai
// process. cleanupSession/recoverSession must not touch shared state
// (_meta.json, the lock file) in that case — a second claude-app launch may
// have taken over the lock, and restoring/deleting it here would corrupt
// that live session instead of our own.
function lockHeldByAnotherLiveProcess(lock: ClaudeSessionLock | null): boolean {
  return lock !== null && lock.pid !== process.pid && isProcessAlive(lock.pid);
}

/** Verification failed, but the user must still get Claude Desktop and Relay back. Undo
 * Relay's entry, and keep a copy of every file this moves or edits. */
function recoverKeepingCopies(lock: ClaudeSessionLock | null): boolean {
  const suffix = `.relay-saved-${Date.now()}`;
  const setAside = (path: string) => { if (lstatSync(path, { throwIfNoEntry: false })) renameSync(path, path + suffix); };
  const read = (path: string) => { try { return readMetaJson(path); } catch { return null; } };
  return safeCleanupStep('recover with copies', () => {
    const metaPath = getMetaJsonPath();
    const backupPath = `${metaPath}.bak`;
    const current = read(metaPath);
    const backup = read(backupPath);
    if (current) {
      const known = new Set(backup?.entries.map(entry => entry.id));
      const kept = current.entries.filter(entry => lock ? entry.id !== lock.uuid : entry.name !== gatewayName || known.has(entry.id));
      if (kept.length !== current.entries.length || current.appliedId === lock?.uuid) {
        copyFileSync(metaPath, metaPath + suffix, constants.COPYFILE_EXCL);
        const applied = [current.appliedId, backup?.appliedId].find(id => kept.some(entry => entry.id === id));
        writeMetaJson({ ...current, entries: kept, appliedId: applied ?? '' });
      }
      setAside(backupPath);
    } else {
      setAside(metaPath);
      if (backup) renameSync(backupPath, metaPath);
      else setAside(backupPath);
    }
    if (lock) {
      if ('previousDeploymentMode' in lock) restoreDeploymentMode(lock.previousDeploymentMode ?? null);
      setAside(join(getConfigLibraryPath(), `${lock.uuid}.json`));
    }
    setAside(getSessionLockPath());
  });
}

/** Recovery for a person waiting at the terminal: it never leaves them stuck. */
export function recoverSessionForUser(): RecoverSessionResult {
  const result = recoverSession();
  if (result.recovered || result.liveSession) return result;
  if (!recoverKeepingCopies(readSessionLock())) return result;
  return { recovered: true, message: `Restored Claude Desktop. Files Relay could not verify were kept as *.relay-saved-* in ${getClaudeDesktopHome()}.` };
}

export type RecoverSessionResult = {
  recovered: boolean;
  blocked?: boolean;
  liveSession?: boolean;
  message: string;
};

export function recoverSession(): RecoverSessionResult {
  const state = inspectSessionLock();
  if (state.status === 'blocked') {
    return { recovered: false, blocked: true, message: 'Cannot safely read the claude-app session lock. Check it before retrying --restore.' };
  }
  const lock = state.status === 'valid' ? state.lock : null;
  if (lockHeldByAnotherLiveProcess(lock)) {
    return {
      recovered: false,
      blocked: true,
      liveSession: true,
      message: `Another relay-ai claude-app session is running (pid ${lock!.pid}). Ctrl+C it first, then run --restore.`,
    };
  }
  let recovered = lock ? restoreOwnedSession(lock) : safeCleanupStep('restore _meta.json', restoreMetaJson);
  if (recovered && state.status === 'corrupt') {
    recovered = inspectSessionLock().status === 'corrupt' && removeSessionLock();
  }
  if (!recovered) {
    return { recovered: false, blocked: true, message: 'Could not restore Claude Desktop. Check the files and retry --restore.' };
  }
  if (lock && launchedGateway?.uuid === lock.uuid) launchedGateway = undefined;
  if (state.status === 'corrupt') {
    return { recovered: true, message: 'Cleared a corrupt claude-app session lock and restored shared config.' };
  }
  return { recovered: true, message: 'Restored Claude Desktop relay-ai config.' };
}

export function waitForShutdown(signal?: AbortSignal): Promise<'sigint' | 'sigterm'> {
  return new Promise(resolve => {
    const cleanup = (): void => {
      process.removeListener('SIGINT', onSigint);
      process.removeListener('SIGTERM', onSigterm);
    };
    const onSigint = (): void => {
      cleanup();
      resolve('sigint');
    };
    const onSigterm = (): void => {
      cleanup();
      resolve('sigterm');
    };
    process.once('SIGINT', onSigint);
    process.once('SIGTERM', onSigterm);
    signal?.addEventListener('abort', cleanup, { once: true });
  });
}

export function cleanupSession(uuid: string): void {
  const lock = readSessionLock();
  if (lock?.uuid === uuid) {
    if (lock.pid === process.pid) restoreOwnedSession(lock);
  } else {
    safeCleanupStep('remove unreferenced gateway', () => removeRelayAiConfig(uuid, lock));
  }
  if (launchedGateway?.uuid === uuid) launchedGateway = undefined;
}

export function setupExitCleanup(uuid: string, signal?: AbortSignal): void {
  // A step throwing (e.g. disk full mid-Ctrl+C) must not surface as an
  // uncaught exception on the 'exit' event — Node has no recovery path left
  // at that point and would print a raw stack trace instead of cleaning up
  // what it still can. cleanupSession's own steps are independently guarded
  // by safeCleanupStep; this is the last line of defense around the whole call.
  const onExit = () => {
    try {
      cleanupSession(uuid);
    } catch (err) {
      console.error(`[claude-app] cleanup failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  process.once('exit', onExit);
  signal?.addEventListener('abort', () => process.removeListener('exit', onExit), { once: true });
}

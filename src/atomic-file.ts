import { randomUUID } from 'node:crypto';
import { closeSync, openSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Readers see a complete snapshot. Concurrent saves still use the last rename. */
export function writePrivateFileAtomically(path: string, data: Buffer): void {
  const temp = join(dirname(path), `.relay-${randomUUID()}.tmp`);
  // Only clean up a file we successfully created.
  const fd = openSync(temp, 'wx', 0o600);
  try {
    try {
      writeFileSync(fd, data);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, path);
  } catch (error) {
    try { unlinkSync(temp); } catch { /* keep the original error */ }
    throw error;
  }
}

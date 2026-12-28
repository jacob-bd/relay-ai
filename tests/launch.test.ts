// tests/launch.test.ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBinaryOnPath } from '../src/binary-lookup.js';
import { buildClaudeArgs, findClaudeBinary } from '../src/launch.js';
import { setAppPathOverride } from '../src/config.js';

describe('buildClaudeArgs', () => {
  it('leaves the native Claude model unchanged when transparent mode has no Relay start model', () => {
    expect(buildClaudeArgs(undefined, ['-c'])).toEqual(['-c']);
  });

  it('builds model args when no extra args are provided', () => {
    expect(buildClaudeArgs('claude-sonnet-4-6', [])).toEqual(['--model', 'claude-sonnet-4-6']);
  });

  it('preserves -c', () => {
    expect(buildClaudeArgs('claude-sonnet-4-6', ['-c'])).toEqual(['--model', 'claude-sonnet-4-6', '-c']);
  });

  it('preserves resume session id', () => {
    expect(buildClaudeArgs('claude-sonnet-4-6', ['--resume', 'abc-123'])).toEqual([
      '--model',
      'claude-sonnet-4-6',
      '--resume',
      'abc-123',
    ]);
  });

  it('preserves prompt text', () => {
    expect(buildClaudeArgs('claude-sonnet-4-6', ['--print', 'hello'])).toEqual([
      '--model',
      'claude-sonnet-4-6',
      '--print',
      'hello',
    ]);
  });
});

describe('findBinaryOnPath', () => {
  it('trusts a PATH hit by default', () => {
    const result = findBinaryOnPath('claude', ['/fallback/claude'], {
      runWhich: () => '/path/claude\n',
      exists: () => false,
      isWindows: false,
    });

    expect(result).toBe('/path/claude');
  });

  it('revalidates a PATH hit when requested', () => {
    const result = findBinaryOnPath('antigravity', ['/fallback/antigravity'], {
      runWhich: () => '/missing/antigravity\n',
      exists: path => path === '/fallback/antigravity',
      verifyWhichResult: true,
      isWindows: false,
    });

    expect(result).toBe('/fallback/antigravity');
  });

  it('prefers .cmd wrappers on Windows', () => {
    const result = findBinaryOnPath('codex', [], {
      runWhich: () => 'C:\\bin\\codex\nC:\\bin\\codex.cmd\n',
      exists: () => true,
      isWindows: true,
    });

    expect(result).toBe('C:\\bin\\codex.cmd');
  });

  it('never shell-interprets the binary name in the default which lookup', () => {
    // Regression: commit d887984 hardened detection to argv-based execFileSync;
    // the shared-helper refactor reintroduced shell-string execSync. A name with
    // shell metacharacters must not execute anything.
    const marker = join(mkdtempSync(join(tmpdir(), 'relay-inj-')), 'pwned');
    try {
      const result = findBinaryOnPath(`no-such-binary; touch ${marker}`, []);
      expect(result).toBeNull();
      expect(existsSync(marker)).toBe(false);
    } finally {
      rmSync(join(marker, '..'), { recursive: true, force: true });
    }
  });
});

describe('findClaudeBinary app path override', () => {
  let tempHome: string;
  let previousRelayHome: string | undefined;

  beforeEach(() => {
    tempHome = mkdtempSync(join(tmpdir(), 'relay-ai-launch-test-'));
    previousRelayHome = process.env['RELAY_AI_HOME'];
    process.env['RELAY_AI_HOME'] = join(tempHome, 'relay-home');
  });

  afterEach(() => {
    rmSync(tempHome, { recursive: true, force: true });
    if (previousRelayHome === undefined) delete process.env['RELAY_AI_HOME'];
    else process.env['RELAY_AI_HOME'] = previousRelayHome;
  });

  it('prefers a saved app path override over auto-detection', () => {
    const customClaude = join(tempHome, 'custom-claude');
    writeFileSync(customClaude, '#!/bin/sh\n');
    setAppPathOverride('claude', customClaude);

    expect(findClaudeBinary()).toBe(customClaude);
  });
});

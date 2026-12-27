// tests/cli.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  antigravityAppHelpText,
  antigravityCliHelpText,
  antigravityIdeHelpText,
  parseArgs,
  rootHelpText,
  claudeHelpText,
  serverHelpText,
  modelsHelpText,
  main,
  isToolLaunch,
  shouldRefreshModelsDev,
} from '../src/cli.js';
import { VERSION } from '../src/constants.js';
import { codexHelpText } from '../src/codex.js';
import { codexAppHelpText } from '../src/codex-app.js';
import { claudeAppHelpText } from '../src/claude-app.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseArgs', () => {
  it('parses bare root command without launching claude', () => {
    expect(parseArgs([])).toEqual({
      command: 'root',
      showHelp: true,
      showVersion: false,
      dryRun: false,
      setup: false,
      trace: false,
      vertex: false,
      claudeArgs: [],
    });
  });

  it('parses root help', () => {
    expect(parseArgs(['--help'])).toMatchObject({
      command: 'root',
      showHelp: true,
      claudeArgs: [],
    });
  });

  it('parses root version', () => {
    expect(parseArgs(['--version'])).toMatchObject({
      command: 'root',
      showVersion: true,
      claudeArgs: [],
    });
  });

  it('parses claude command with no passthrough args', () => {
    expect(parseArgs(['claude'])).toMatchObject({
      command: 'claude',
      showHelp: false,
      dryRun: false,
      setup: false,
      trace: false,
      claudeArgs: [],
    });
  });

  it('claude takes the same --with-native / --relay-only flags as codex', () => {
    expect(parseArgs(['claude', '--with-native'])).toMatchObject({ command: 'claude', codexLaunchMode: 'mixed', claudeArgs: [] });
    expect(parseArgs(['claude', '--relay-only'])).toMatchObject({ command: 'claude', codexLaunchMode: 'relay-only', claudeArgs: [] });
    expect(parseArgs(['claude', '--with-native', '--relay-only']).error).toMatch(/cannot be used together/);
  });

  it('passes claude -c through unchanged', () => {
    expect(parseArgs(['claude', '-c']).claudeArgs).toEqual(['-c']);
  });

  it('passes claude resume session through unchanged', () => {
    expect(parseArgs(['claude', '--resume', 'abc-123']).claudeArgs).toEqual(['--resume', 'abc-123']);
  });

  it('keeps starter dry-run while passing claude -c through', () => {
    expect(parseArgs(['claude', '--dry-run', '-c'])).toMatchObject({
      command: 'claude',
      dryRun: true,
      claudeArgs: ['-c'],
    });
  });

  it('passes everything after separator to claude unchanged', () => {
    expect(parseArgs(['claude', '--', '--print', 'hello']).claudeArgs).toEqual(['--print', 'hello']);
  });

  it('treats claude help as starter claude help', () => {
    expect(parseArgs(['claude', '--help'])).toMatchObject({
      command: 'claude',
      showHelp: true,
      claudeArgs: [],
    });
  });

  it('consumes the per-launch delay on both desktop commands', () => {
    expect(parseArgs(['chatgpt', '--thread-unload-delay-secs=1800', '--config'])).toMatchObject({
      codexAppThreadUnloadDelaySecs: 1800, claudeArgs: ['--config'],
    });
    expect(parseArgs(['codex-app', '--thread-unload-delay-secs', '30'])).toMatchObject({
      codexAppThreadUnloadDelaySecs: 30, claudeArgs: [],
    });
  });

  it.each(['--thread-unload-delay-secs', '--set-thread-unload-delay-secs'])('validates %s as whole seconds', flag => {
    expect(parseArgs(['codex-app', flag]).error).toContain(flag);
    for (const value of ['', '0', '-5', '2.5', '1e3', '0x20', '30m', 'NaN', '9007199254740992']) {
      expect(parseArgs(['codex-app', `${flag}=${value}`]).error).toMatch(/positive.*seconds/i);
    }
    expect(parseArgs(['codex-app', flag, '10', '--restore']).error).toBeTruthy();
  });

  it('parses codex-app command', () => {
    expect(parseArgs(['codex-app'])).toMatchObject({
      command: 'codex-app',
      showHelp: false,
      claudeArgs: [],
    });
  });

  it('consumes the non-interactive Codex App confirmation flag', () => {
    expect(parseArgs(['codex-app', '--yes'])).toMatchObject({
      command: 'codex-app',
      assumeYes: true,
      claudeArgs: [],
    });
    expect(parseArgs(['chatgpt', '-y'])).toMatchObject({
      command: 'codex-app',
      assumeYes: true,
      claudeArgs: [],
    });
  });

  it('parses codex command', () => {
    expect(parseArgs(['codex'])).toMatchObject({
      command: 'codex',
      showHelp: false,
      claudeArgs: [],
    });
  });

  it('parses codex help flag', () => {
    expect(parseArgs(['codex', '--help'])).toMatchObject({
      command: 'codex',
      showHelp: true,
    });
  });

  it('consumes codex --trace without passing it to Codex CLI', () => {
    expect(parseArgs(['codex', '--trace'])).toMatchObject({
      command: 'codex',
      trace: true,
      claudeArgs: [],
    });
    expect(parseArgs(['codex', '--trace', '-s', 'danger-full-access'])).toMatchObject({
      command: 'codex',
      trace: true,
      claudeArgs: ['-s', 'danger-full-access'],
    });
  });

  it('selects mixed or Relay-only Codex launch mode and rejects both', () => {
    expect(parseArgs(['codex', '--with-native']).codexLaunchMode).toBe('mixed');
    expect(parseArgs(['codex', '--relay-only']).codexLaunchMode).toBe('relay-only');
    expect(parseArgs(['codex', '--with-native', '--relay-only']).error).toContain('cannot be used together');
    expect(parseArgs(['codex-app', '--with-native']).codexLaunchMode).toBe('mixed');
    // Retired flag: still accepted so old commands keep working.
    expect(parseArgs(['chatgpt', '--with-native', '--codex-usage-unlock'])).toMatchObject({ codexUsageUnlock: true, codexLaunchMode: 'mixed', claudeArgs: [] });
    expect(parseArgs(['codex-app']).codexUsageUnlock).toBeFalsy();
  });

  it('accepts --pool for every supported tool without forwarding it', () => {
    expect(parseArgs(['claude', '--pool'])).toMatchObject({ command: 'claude', pool: true, claudePool: true, claudeArgs: [] });
    expect(parseArgs(['codex', '--pool'])).toMatchObject({ command: 'codex', pool: true, codexPool: true, claudeArgs: [] });
    for (const [input, expectedCommand] of [
      ['codex-app', 'codex-app'],
      ['chatgpt', 'codex-app'],
      ['claude-app', 'claude-app'],
      ['gemini', 'gemini'],
      ['agy', 'agy'],
      ['antigravity', 'antigravity'],
      ['antigravity-ide', 'antigravity-ide'],
    ] as const) {
      const parsed = parseArgs([input, '--pool']);
      expect(parsed).toMatchObject({ command: expectedCommand, pool: true, claudeArgs: [] });
      expect(parsed.error).toBeUndefined();
    }
  });

  it('consumes relay launch flags for claude and codex', () => {
    expect(parseArgs(['claude', '--provider', 'groq', '--model', 'llama-3.3-70b', '-p', 'hi'])).toMatchObject({
      command: 'claude',
      launchProvider: 'groq',
      launchModel: 'llama-3.3-70b',
      claudeArgs: ['-p', 'hi'],
    });
    expect(parseArgs(['codex', '--provider=zen', '--model=deepseek-v4-flash-free', 'exec', 'fix'])).toMatchObject({
      command: 'codex',
      launchProvider: 'zen',
      launchModel: 'deepseek-v4-flash-free',
      claudeArgs: ['exec', 'fix'],
    });
  });

  it('accepts transparent proxy mode with or without an explicit Claude model', () => {
    expect(parseArgs(['claude', '--http-proxy'])).toMatchObject({
      command: 'claude',
      httpProxy: true,
      claudeArgs: [],
    });
    expect(parseArgs([
      'claude',
      '--http-proxy',
      '--provider',
      'moonshot',
      '--model',
      'kimi-k3',
    ])).toMatchObject({
      command: 'claude',
      httpProxy: true,
      launchProvider: 'moonshot',
      launchModel: 'kimi-k3',
      claudeArgs: [],
    });
  });

  it('rejects transparent proxy mode for Claude Desktop', () => {
    expect(parseArgs(['claude-app', '--http-proxy'])).toMatchObject({
      command: 'claude-app',
      error: '--http-proxy is available only for relay-ai claude',
    });
  });

  it('parses server command', () => {
    expect(parseArgs(['server'])).toMatchObject({
      command: 'server',
      showHelp: false,
      vertex: false,
      claudeArgs: [],
    });
  });

  it('parses server --vertex', () => {
    expect(parseArgs(['server', '--vertex'])).toMatchObject({
      command: 'server',
      vertex: true,
      showHelp: false,
    });
  });

  it('parses server --trace', () => {
    expect(parseArgs(['server', '--trace'])).toMatchObject({
      command: 'server',
      trace: true,
    });
    expect(parseArgs(['server', '--quick', '--trace'])).toMatchObject({
      command: 'server',
      serverQuick: true,
      trace: true,
    });
  });

  it('parses server quick-start aliases', () => {
    expect(parseArgs(['server', '--quick'])).toMatchObject({
      command: 'server',
      serverQuick: true,
    });
    expect(parseArgs(['server', '--saved'])).toMatchObject({
      command: 'server',
      serverQuick: true,
    });
  });

  it('parses one-run server options', () => {
    expect(parseArgs([
      'server',
      '--quick',
      '--listen',
      'network',
      '--providers',
      'openai,anthropic',
      '--free-only',
      '--no-mask-gateway-ids',
      '--password',
      'secret',
    ])).toMatchObject({
      command: 'server',
      serverQuick: true,
      serverListenMode: 'network',
      serverProvidersMode: 'specific',
      serverProviderIds: ['openai', 'anthropic'],
      serverFreeOnly: true,
      serverMaskGatewayIds: false,
      serverPassword: 'secret',
    });
  });

  it('parses server provider presets and mask flag', () => {
    expect(parseArgs(['server', '--providers', 'all', '--mask-gateway-ids'])).toMatchObject({
      command: 'server',
      serverProvidersMode: 'all',
      serverMaskGatewayIds: true,
    });
    expect(parseArgs(['server', '--providers=favorites'])).toMatchObject({
      command: 'server',
      serverProvidersMode: 'favorites',
    });
    expect(parseArgs(['server', '--no-free-only'])).toMatchObject({
      command: 'server',
      serverFreeOnly: false,
    });
  });

  it('parses server help', () => {
    expect(parseArgs(['server', '--help'])).toMatchObject({
      command: 'server',
      showHelp: true,
    });
  });

  it('rejects removed server flags', () => {
    expect(parseArgs(['server', '--select'])).toMatchObject({
      command: 'server',
      error: 'Unknown server option: --select',
    });
    expect(parseArgs(['server', '--favorites'])).toMatchObject({
      command: 'server',
      error: 'Unknown server option: --favorites',
    });
    expect(parseArgs(['server', '--mask-vendors'])).toMatchObject({
      command: 'server',
      error: 'Unknown server option: --mask-vendors',
    });
  });

  it('rejects unknown server options', () => {
    expect(parseArgs(['server', '--port', '1234'])).toMatchObject({
      command: 'server',
      error: 'Unknown server option: --port',
    });
  });

  it('parses models command', () => {
    expect(parseArgs(['models'])).toMatchObject({
      command: 'models',
      showHelp: false,
      claudeArgs: [],
    });
  });

  it('still accepts the retired favorites --agy flag, as the general list', () => {
    expect(parseArgs(['favorites', '--agy'])).toMatchObject({
      command: 'models',
      modelCatalogScope: 'global',
      favoritesAgy: true,
      showHelp: false,
      claudeArgs: [],
    });
  });

  it('parses models help', () => {
    expect(parseArgs(['models', '--help'])).toMatchObject({
      command: 'models',
      showHelp: true,
    });
  });

  it('rejects unknown models options', () => {
    expect(parseArgs(['models', '--filter', 'groq'])).toMatchObject({
      command: 'models',
      error: 'Unknown models option: --filter',
    });
  });

  it('parses providers command', () => {
    expect(parseArgs(['providers'])).toMatchObject({
      command: 'providers',
      showHelp: false,
      claudeArgs: [],
    });
  });

  it('consumes ui --trace', () => {
    expect(parseArgs(['ui', '--trace'])).toMatchObject({
      command: 'ui',
      trace: true,
      claudeArgs: [],
    });
  });

  it('consumes ui --server', () => {
    expect(parseArgs(['ui', '--server'])).toMatchObject({
      command: 'ui',
      uiServerMode: true,
    });
  });

  it('parses providers import subcommand', () => {
    expect(parseArgs(['providers', 'import'])).toMatchObject({
      command: 'providers',
      claudeArgs: ['import'],
    });
  });

  it('parses providers help', () => {
    expect(parseArgs(['providers', '--help'])).toMatchObject({
      command: 'providers',
      showHelp: true,
    });
  });
});

describe('CLI background refresh safety', () => {
  it('does not start models.dev refresh for help or recovery commands', () => {
    expect(shouldRefreshModelsDev(parseArgs(['--help']))).toBe(false);
    expect(shouldRefreshModelsDev(parseArgs(['codex-app', '--help']))).toBe(false);
    expect(shouldRefreshModelsDev(parseArgs(['codex-app', '--restore']))).toBe(false);
    expect(shouldRefreshModelsDev(parseArgs(['codex', '--restore']))).toBe(false);
  });

  it('keeps models.dev refresh for an actual launch command', () => {
    expect(shouldRefreshModelsDev(parseArgs(['codex-app', '--provider', 'p', '--model', 'm']))).toBe(true);
  });
});

describe('Antigravity help', () => {
  it('advertises cross-platform trace log locations', () => {
    for (const help of [
      antigravityCliHelpText(),
      antigravityAppHelpText(),
      antigravityIdeHelpText(),
    ]) {
      expect(help).toContain('~/.relay-ai/logs/');
      expect(help).not.toContain('/tmp/');
    }
  });
});

describe('help text', () => {
  it('root help documents every accepted command and alias', () => {
    const help = rootHelpText();
    const commands = [
      'claude',
      'claude-app',
      'codex',
      'codex-app',
      'antigravity',
      'server',
      'models',
      'favorites',
      'providers',
    ];

    expect(help).toContain(`v${VERSION}`);
    for (const command of commands) {
      expect(help).toContain(`relay-ai ${command}`);
      expect(parseArgs([command]).error).toBeUndefined();
    }
    expect(help).toContain('relay-ai --version');
    expect(help).toContain('relay-ai --help');
    expect(help).toContain('relay-ai --ai');
    for (const option of ['-h', '--help', '-v', '--version', '--ai', '--install', '--force']) {
      expect(help).toContain(option);
    }
    expect(help).toContain('local providers');
    expect(help).toContain('Commands:');
    expect(help).toContain('Launch OpenAI Codex CLI');
    expect(help).toContain('relay-ai antigravity');
    expect(help).toContain('every\n  effort level it supports');
    expect(help).toContain('Binary aliases:');
    expect(help).toContain('relayai');
    expect(help).toContain('relay       Same CLI as relay-ai (shortest)');
    expect(help).not.toContain('relai');
  });

  it('claude help includes starter options, providers, and switch menu', () => {
    const help = claudeHelpText();

    expect(help).toContain(`v${VERSION}`);
    expect(help).toContain('relay-ai claude --resume abc-123');
    expect(help).toContain('relay-ai claude -c');
    expect(help).toContain('--dry-run');
    expect(help).toContain('--setup');
    expect(help).toContain('--trace');
    expect(help).toContain('--provider');
    expect(help).toContain('--model');
    expect(help).toContain('--http-proxy');
    expect(help).toContain('normal Anthropic login');
    expect(help).toContain('Registry');
    expect(help).toContain('Model switching');
    expect(help).toContain('relay-ai models');
    expect(help).toContain('settings.json');
  });

  it('server help explains wizard, endpoints, and network behavior', () => {
    const help = serverHelpText();
    expect(help).toContain('wizard');
    expect(help).toMatch(/Claude[\s\S]*Cowork/);

    expect(help).toContain(`v${VERSION}`);
    expect(help).toContain('relay-ai server');
    expect(help).toContain('relay-ai server --quick');
    expect(help).toContain('relay-ai server --vertex');
    for (const option of ['--quick', '--saved', '--listen', '--providers', '--free-only', '--no-free-only', '--mask-gateway-ids', '--no-mask-gateway-ids', '--password', '--trace']) {
      expect(help).toContain(option);
    }
    expect(help).toContain('RELAY_AI_SERVER_PASSWORD');
    expect(help).toContain('docs/DOCKER.md');
    expect(help).toContain('registry providers');
    expect(help).toContain('Vertex AI');
    expect(help).toContain('17645');
    expect(help).toContain('ANTHROPIC_BASE_URL');
    expect(help).toContain('OPENAI_BASE_URL');
    expect(help).toContain('network');
    expect(help).toContain('server password');
    expect(help).toContain('assets/vertex-models.example.json');
  });

  it('models help explains favorites, local providers, and /model behavior', () => {
    const help = modelsHelpText();

    expect(help).toContain(`v${VERSION}`);
    expect(help).toContain('relay-ai favorites');
    expect(help).toContain('favorites');
    expect(help).toContain('registry');
    expect(help).toContain('/model');
    expect(help).toContain('50');
    expect(help).toContain('once per effort level');
    expect(help).not.toContain('--agy');
    expect(help).toContain('~/.relay-ai/config.json');
  });

  it('parses Codex Sub-agents as an independent models scope', () => {
    expect(parseArgs(['subagents'])).toMatchObject({
      command: 'models',
      modelCatalogScope: 'codex-subagents',
    });
    expect(parseArgs(['subagents', '--agy']).error).toContain('does not accept');
  });

  it('documents the empty independent Codex Sub-agents catalog', () => {
    const help = modelsHelpText();
    expect(help).toContain('relay-ai subagents');
    expect(help).toContain('starts empty');
    expect(help).toContain('General Favorites');
    expect(help).toContain('does not sync');
  });

  it('uses Sub-agents wording in the dedicated help output', () => {
    const help = modelsHelpText('codex-subagents');
    expect(help).toContain('Search all models');
    expect(help).toContain('Codex SubAgent');
    expect(help).toContain('one model');
    expect(help).toContain('max 1');
    expect(help).not.toContain('Back to favorites');
    expect(help).not.toContain('favorite models');
  });

  it('app and Codex help document every relay-ai-managed option', () => {
    const codex = codexHelpText();
    for (const option of ['--trace', '--provider', '--model', '--vertex', '--with-native', '--relay-only', '--restore', '--config', '--help', '--version']) {
      expect(codex).toContain(option);
    }

    const codexApp = codexAppHelpText();
    expect(codexApp).toContain('--thread-unload-delay-secs');
    expect(codexApp).toContain('--set-thread-unload-delay-secs');
    for (const option of ['--vertex', '--with-native', '--relay-only', '--restore', '--config', '--help', '--version']) {
      expect(codexApp).toContain(option);
    }

    const claudeApp = claudeAppHelpText();
    for (const option of ['--trace', '--restore', '--help', '--version']) {
      expect(claudeApp).toContain(option);
    }
  });
});

describe('main routing', () => {
  it('saves or clears the desktop preference without launching, refreshing models or touching Codex', async () => {
    const args = ['codex-app', '--set-thread-unload-delay-secs', '1800'];
    expect(isToolLaunch(parseArgs(args))).toBe(false);
    expect(shouldRefreshModelsDev(parseArgs(args))).toBe(false);
    const home = mkdtempSync(join(tmpdir(), 'relay-delay-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    vi.stubEnv('CODEX_HOME', home);
    const config = join(home, 'config.toml');
    writeFileSync(config, 'thread_unload_delay_secs = 600\n');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const saved = () => JSON.parse(readFileSync(join(home, 'config.json'), 'utf8'));
    try {
      expect(await main(args)).toBe(0);
      expect(saved().codexAppThreadUnloadDelaySecs).toBe(1800);
      expect([...log.mock.calls, ...warn.mock.calls].flat().join('\n')).toMatch(/switch.*thread not found/i);
      expect(await main(['chatgpt', '--set-thread-unload-delay-secs=default'])).toBe(0);
      expect(saved()).not.toHaveProperty('codexAppThreadUnloadDelaySecs');
      expect(readFileSync(config, 'utf8')).toBe('thread_unload_delay_secs = 600\n');
    } finally {
      vi.unstubAllEnvs();
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('prints root help and returns 0 for no args', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await expect(main([])).resolves.toBe(0);
    expect(log.mock.calls.flat().join('\n')).toContain('relay-ai claude');
  });

  it('prints root help and returns 1 for unknown root subcommands', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(main(['not-a-command'])).resolves.toBe(1);
    expect(error.mock.calls.flat().join('\n')).toContain('Unknown command: not-a-command');
    expect(log.mock.calls.flat().join('\n')).toContain('relay-ai claude');
  });

  it('prints server help and returns 0', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await expect(main(['server', '--help'])).resolves.toBe(0);
    expect(log.mock.calls.flat().join('\n')).toContain('relay-ai server');
  });

  // Regression: parseArgs sets showHelp for '--help' but does not include it in
  // claudeArgs, so a dispatch branch that forgets to check parsed.showHelp
  // silently drops the flag and falls through to the real command — for
  // claude-app/codex-app that means hitting the "requires an interactive
  // terminal" error instead of printing help.
  it('prints claude-app help and returns 0', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(main(['claude-app', '--help'])).resolves.toBe(0);
    expect(log.mock.calls.flat().join('\n')).toContain('relay-ai claude-app');
    expect(error).not.toHaveBeenCalled();
  });

  it('prints codex-app help and returns 0', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(main(['codex-app', '--help'])).resolves.toBe(0);
    expect(log.mock.calls.flat().join('\n')).toContain('relay-ai codex-app');
    expect(log.mock.calls.flat().join('\n')).toContain('Linux');
    expect(log.mock.calls.flat().join('\n')).toContain('--yes');
    expect(error).not.toHaveBeenCalled();
  });

  it('rejects ambiguous non-interactive Codex App launches', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(main(['codex-app', '--yes'])).resolves.toBe(1);
    expect(error.mock.calls.flat().join('\n')).toContain(
      '--yes requires --provider, --model, and either --with-native or --relay-only',
    );
  });

  it('accepts --pool for the ChatGPT/Codex desktop app and dispatches it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(main(['chatgpt', '--pool'])).resolves.toBe(1);
    expect(error.mock.calls.flat().join('\n')).not.toContain('--pool is only supported by relay-ai codex');
  });

  it('resets and prints the provider trace for providers --trace', async () => {
    const home = mkdtempSync(join(tmpdir(), 'relay-ai-provider-trace-'));
    const previousHome = process.env.RELAY_AI_HOME;
    const previousTrace = process.env.RELAY_AI_TRACE;
    process.env.RELAY_AI_HOME = home;
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      const stalePath = join(home, 'logs', 'provider-debug.log');
      mkdirSync(join(home, 'logs'), { recursive: true });
      writeFileSync(stalePath, 'stale provider trace');

      await expect(main(['providers', '--trace', 'list'])).resolves.toBe(0);

      expect(readFileSync(stalePath, 'utf8')).not.toContain('stale provider trace');
      expect(log.mock.calls.flat().join('\n')).toContain('Full log:');
    } finally {
      log.mockRestore();
      rmSync(home, { recursive: true, force: true });
      if (previousHome === undefined) delete process.env.RELAY_AI_HOME;
      else process.env.RELAY_AI_HOME = previousHome;
      if (previousTrace === undefined) delete process.env.RELAY_AI_TRACE;
      else process.env.RELAY_AI_TRACE = previousTrace;
    }
  });
});

describe('parseArgs — antigravity commands', () => {
  it('parses antigravity app command with no passthrough args', () => {
    expect(parseArgs(['antigravity'])).toMatchObject({
      command: 'antigravity',
      showHelp: false,
      dryRun: false,
      trace: false,
      claudeArgs: [],
    });
  });

  it('parses antigravity app --help', () => {
    expect(parseArgs(['antigravity', '--help'])).toMatchObject({
      command: 'antigravity',
      showHelp: true,
      claudeArgs: [],
    });
  });

  it('consumes relay launch flags for antigravity app', () => {
    expect(parseArgs(['antigravity', '--provider=zen', '--model=deepseek-v4-flash-free', '--wait'])).toMatchObject({
      command: 'antigravity',
      launchProvider: 'zen',
      launchModel: 'deepseek-v4-flash-free',
      claudeArgs: ['--wait'],
    });
  });

  it('parses agy command with no passthrough args', () => {
    expect(parseArgs(['agy'])).toMatchObject({
      command: 'agy',
      showHelp: false,
      dryRun: false,
      trace: false,
      claudeArgs: [],
    });
  });

  it('parses agy --help', () => {
    expect(parseArgs(['agy', '--help'])).toMatchObject({
      command: 'agy',
      showHelp: true,
      claudeArgs: [],
    });
  });

  it('parses agy --version', () => {
    expect(parseArgs(['agy', '--version'])).toMatchObject({
      command: 'agy',
      showVersion: true,
      claudeArgs: [],
    });
  });

  it('passes agy passthrough args unchanged', () => {
    expect(parseArgs(['agy', '-p', 'say hello']).claudeArgs).toEqual(['-p', 'say hello']);
  });

  it('consumes agy --trace without passing it to agy', () => {
    expect(parseArgs(['agy', '--trace'])).toMatchObject({
      command: 'agy',
      trace: true,
    });
    expect(parseArgs(['agy', '--trace']).claudeArgs).toEqual([]);
  });

  it('consumes relay launch flags for agy', () => {
    expect(parseArgs(['agy', '--provider=zen', '--model=deepseek-v4-flash-free', '-p', 'fix'])).toMatchObject({
      command: 'agy',
      launchProvider: 'zen',
      launchModel: 'deepseek-v4-flash-free',
      claudeArgs: ['-p', 'fix'],
    });
  });

  it('passes everything after separator to agy unchanged', () => {
    expect(parseArgs(['agy', '--', '-p', 'hello']).claudeArgs).toEqual(['-p', 'hello']);
  });

  it('parses antigravity-ide command with no passthrough args', () => {
    expect(parseArgs(['antigravity-ide'])).toMatchObject({
      command: 'antigravity-ide',
      showHelp: false,
      dryRun: false,
      trace: false,
      claudeArgs: [],
    });
  });

  it('parses antigravity-ide --help', () => {
    expect(parseArgs(['antigravity-ide', '--help'])).toMatchObject({
      command: 'antigravity-ide',
      showHelp: true,
      claudeArgs: [],
    });
  });

  it('consumes antigravity-ide --trace', () => {
    expect(parseArgs(['antigravity-ide', '--trace'])).toMatchObject({
      command: 'antigravity-ide',
      trace: true,
    });
    expect(parseArgs(['antigravity-ide', '--trace']).claudeArgs).toEqual([]);
  });

  it('passes antigravity-ide passthrough args unchanged', () => {
    expect(parseArgs(['antigravity-ide', '--user-data-dir', '/tmp/test']).claudeArgs).toEqual(['--user-data-dir', '/tmp/test']);
  });

  it('parses antigravity-ide --use-existing-profile', () => {
    expect(parseArgs(['antigravity-ide', '--use-existing-profile'])).toMatchObject({
      command: 'antigravity-ide',
      useExistingProfile: true,
      claudeArgs: [],
    });
  });

  it('parses antigravity-ide --restore', () => {
    expect(parseArgs(['antigravity-ide', '--restore'])).toMatchObject({
      command: 'antigravity-ide',
      restore: true,
      claudeArgs: [],
    });
  });

  it('rejects --use-existing-profile combined with profile arguments', () => {
    expect(parseArgs(['antigravity-ide', '--use-existing-profile', '--user-data-dir=/tmp/test']).error)
      .toBe('--use-existing-profile cannot be combined with --user-data-dir');
    expect(parseArgs(['antigravity-ide', '--use-existing-profile', '--extensions-dir=/tmp/ext']).error)
      .toBe('--use-existing-profile cannot be combined with --extensions-dir');
    expect(parseArgs(['antigravity-ide', '--use-existing-profile', '--profile=Custom']).error)
      .toBe('--use-existing-profile cannot be combined with --profile');
    expect(parseArgs(['antigravity-ide', '--use-existing-profile', '--', '--user-data-dir=/tmp/test']).error)
      .toBe('--use-existing-profile cannot be combined with --user-data-dir');
  });
});

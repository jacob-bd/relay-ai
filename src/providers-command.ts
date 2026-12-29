// src/providers-command.ts — relay-ai providers command

import { toOAuthRegistryId } from './registry/import-build.js';
import { readOAuthAccountLabel } from './registry/oauth-account.js';
import { providerKind } from './registry/provider-kind.js';
import pc from 'picocolors';
import * as p from '@clack/prompts';
import {
  migrateGlobalOpencodeCredential,
  preferredRelayCredentialAuthRef,
  readGlobalOpencodeCredential,
  readStoredOAuthCredential,
  readStoredProviderCredential,
  resolveProviderCredential,
  saveProviderCredential,
} from './env.js';
import {
  formatRegistryAuthLabel,
  resolveProvidersForDisplay,
  type ProviderDisplayEntry,
} from './provider-catalog.js';
import { findOpencodeBinary } from './opencode-serve.js';
import {
  filterTemplates,
  getTemplateById,
  listAddableTemplates,
  listAccountTemplates,
  listSupportedTemplates,
  listVisibleOAuthTemplates,
  supportsAdditionalApiAccounts,
  type ProviderTemplate,
} from './provider-templates.js';
import { addProviderFromTemplate } from './registry/add-template.js';
import {
  addCustomEndpointProvider,
  customEndpointKind,
  updateCustomEndpointProvider,
} from './registry/custom-endpoint.js';
import { validateCustomEndpointUrl } from './registry/url-security.js';
import { importFromOpencode, type ImportConflictChoice, type ImportConflictContext } from './registry/import-opencode.js';
import {
  addOpencodeCloudFromApiKey,
  removeProviderFromRegistry,
  renameProvider,
  toggleProviderEnabled,
  setContextWindowOverride,
  setModelDisplayNameOverride,
} from './registry/crud.js';
import { validateProviderName } from './registry/provider-name.js';
import { loadRegistry, saveRegistry } from './registry/io.js';
import { getAgentProviderModels, getModelDisplayNameOverride, getProviderModels, MODEL_DISPLAY_NAME_MAX_LENGTH, normalizeModelDisplayName, supportsManualModels } from './registry/provider-models.js';
import { runManualModelAddFlow, runManualModelRemoveFlow } from './manual-model-wizard.js';
import { runVertexModelAccessFlow, runVertexModelAddFlow, runVertexModelRemoveFlow, runVertexModelResetFlow } from './vertex-models-wizard.js';
import { isVertexAnthropicProvider } from './registry/vertex-anthropic.js';
import { hasCustomVertexModels } from './vertex-env.js';
import { refreshAllProviderModels, refreshProviderModels, refreshProviderModelsBatch } from './registry/refresh-models.js';
import { resolveModelSource } from './registry/model-source.js';
import { sameProviderTarget } from './registry/validate.js';
import { getRelayAccountUsage, readRelayAccountUsage } from './core/usage.js';
import { formatAccountUsage } from './usage/format.js';
import { resolveRefreshCredential } from './registry/refresh-credentials.js';
import { resolveOrCollectApiKey } from './key-setup.js';
import { authenticateProvider, providerAuthHelpText, type ProviderAuthMethod } from './registry/provider-auth.js';
import { supportsAdditionalOAuthAccounts, supportsNativeOAuth } from './oauth/types.js';
import { browseAllModels } from './prompts.js';
import { cachedModelToLocal } from './registry/materialize.js';
import { loadPreferences, getTrustSystemCertificates, setTrustSystemCertificates } from './config.js';
import {
  applySystemCaTrust, revertSystemCaTrust, isSystemCaActive, isSystemCaSupported,
  TRUST_SYSTEM_CERTS_NOTICE, UNTRUSTED_CERTIFICATE_CODE,
} from './tls-trust.js';
import type { LocalProvider, LocalProviderModel } from './types.js';
import type { RegistryProvider } from './registry/types.js';
import {
  fmtContextWindow,
  fmtCount,
  fmtEnabledStar,
  fmtProvider,
  fmtUrl,
  logConnected,
  printCloudProviderPanel,
  printImportConflictPanel,
  printPanel,
  printProviderDetailPanel,
  relayIntro,
} from './ui.js';

export type ProvidersSubcommand = 'hub' | 'add' | 'import' | 'list' | 'remove' | 'rename' | 'refresh-models' | 'usage' | 'auth' | 'trust-certs' | 'help';

export function parseProvidersArgs(args: string[]): {
  subcommand: ProvidersSubcommand;
  showHelp: boolean;
  removeId?: string;
  /** `providers rename <id> <new name…>` */
  renameName?: string;
  /** `providers add <template-id>` skips the catalog picker. */
  addTemplateId?: string;
  authMethod?: ProviderAuthMethod;
  /** `providers trust-certs [on|off|status]` */
  trustMode?: 'on' | 'off' | 'status';
  /** `providers auth <kind> --new` signs in an additional account. */
  addAccount?: boolean;
  /** `providers usage --json` / `--saved` (last reading, no network). */
  usageJson?: boolean;
  usageSaved?: boolean;
  error?: string;
} {
  if (args.length === 0) return { subcommand: 'hub', showHelp: false };
  const [first, ...rest] = args;
  if (first === '--help' || first === '-h') return { subcommand: 'help', showHelp: true };
  if (first === 'add') {
    const addAccount = rest.includes('--new');
    const operands = rest.filter(arg => arg !== '--new');
    const unknownOption = operands.find(arg => arg.startsWith('-'));
    if (unknownOption) return { subcommand: 'add', showHelp: false, error: `Unknown add option: ${unknownOption}` };
    if (operands.length > 1) return { subcommand: 'add', showHelp: false, error: `Unknown add option: ${operands[1]}` };
    if (addAccount && operands.length === 0) return { subcommand: 'add', showHelp: false, error: 'Usage: relay-ai providers add <id> --new' };
    if (operands.length === 1) return { subcommand: 'add', showHelp: false, addTemplateId: operands[0], ...(addAccount ? { addAccount } : {}) };
    return { subcommand: 'add', showHelp: false };
  }
  if (first === 'import') {
    if (rest.length > 0) return { subcommand: 'import', showHelp: false, error: `Unknown import option: ${rest[0]}` };
    return { subcommand: 'import', showHelp: false };
  }
  if (first === 'list') {
    if (rest.length > 0) return { subcommand: 'list', showHelp: false, error: `Unknown list option: ${rest[0]}` };
    return { subcommand: 'list', showHelp: false };
  }
  if (first === 'auth') {
    if (rest.length === 0) return { subcommand: 'auth', showHelp: true };
    let authMethod: ProviderAuthMethod | undefined;
    let addAccount = false;
    const positional: string[] = [];
    for (const arg of rest) {
      if (arg === '--native') authMethod = 'native';
      else if (arg === '--broker') authMethod = 'broker';
      else if (arg === '--new') addAccount = true;
      else if (arg.startsWith('-')) {
        return { subcommand: 'auth', showHelp: false, error: `Unknown auth option: ${arg}` };
      } else {
        positional.push(arg);
      }
    }
    if (positional.length !== 1) {
      return { subcommand: 'auth', showHelp: false, error: 'Usage: relay-ai providers auth <id>' };
    }
    return { subcommand: 'auth', showHelp: false, removeId: positional[0], authMethod, ...(addAccount ? { addAccount } : {}) };
  }
  if (first === 'remove') {
    if (rest.length === 0) return { subcommand: 'remove', showHelp: false, error: 'Usage: relay-ai providers remove <id>' };
    if (rest.length > 1) return { subcommand: 'remove', showHelp: false, error: `Unknown remove option: ${rest[1]}` };
    return { subcommand: 'remove', showHelp: false, removeId: rest[0] };
  }
  if (first === 'rename') {
    if (rest.length < 2) return { subcommand: 'rename', showHelp: false, error: 'Usage: relay-ai providers rename <id> <new name>' };
    return { subcommand: 'rename', showHelp: false, removeId: rest[0], renameName: rest.slice(1).join(' ') };
  }
  if (first === 'trust-certs') {
    const mode = rest[0] ?? 'status';
    if (rest.length > 1 || (mode !== 'on' && mode !== 'off' && mode !== 'status')) {
      return { subcommand: 'trust-certs', showHelp: false, error: 'Usage: relay-ai providers trust-certs [on|off|status]' };
    }
    return { subcommand: 'trust-certs', showHelp: false, trustMode: mode };
  }
  if (first === 'usage') {
    const usageJson = rest.includes('--json');
    const usageSaved = rest.includes('--saved');
    const operands = rest.filter(arg => arg !== '--json' && arg !== '--saved');
    const unknownOption = operands.find(arg => arg.startsWith('-'));
    if (unknownOption) return { subcommand: 'usage', showHelp: false, error: `Unknown usage option: ${unknownOption}` };
    if (operands.length > 1) return { subcommand: 'usage', showHelp: false, error: 'Usage: relay-ai providers usage [id] [--json] [--saved]' };
    return { subcommand: 'usage', showHelp: false, removeId: operands[0], usageJson, usageSaved };
  }
  if (first === 'refresh-models') {
    if (rest.length === 0) return { subcommand: 'refresh-models', showHelp: false };
    if (rest.length > 1) return { subcommand: 'refresh-models', showHelp: false, error: `Unknown refresh-models option: ${rest[1]}` };
    return { subcommand: 'refresh-models', showHelp: false, removeId: rest[0] };
  }
  return { subcommand: 'hub', showHelp: false, error: `Unknown providers subcommand: ${first}` };
}

export function providersHelpText(): string {
  return `${pc.bold('relay-ai providers')} — manage your AI providers

${pc.bold('Usage:')}
  relay-ai providers
  relay-ai providers add [id] [--new]
  relay-ai providers import
  relay-ai providers list
  relay-ai providers remove <id>
  relay-ai providers rename <id> <new name>
  relay-ai providers refresh-models [id]
  relay-ai providers usage [id] [--json] [--saved]
  relay-ai providers auth <id> [--new]
  relay-ai providers trust-certs [on|off|status]

${pc.bold('Subcommands:')}
  (none)      Provider hub wizard ${pc.dim('[Phase 1.1]')}
  add         Add a provider (Groq, Mistral, Together AI, …); with --new, a second account of one ${pc.dim('[Phase 1.1]')}
  import      Optional one-time import from OpenCode CLI ${pc.dim('[Phase 1.0]')}
  auth        Sign in with OAuth (Antigravity, Claude Code, GitHub Copilot, xAI, OpenAI, ClinePass); --new adds a second account
  list        Show configured providers ${pc.dim('[Phase 1.0]')}
  remove      Remove a provider by id ${pc.dim('[Phase 1.1]')}
  rename      Change a provider's display name (id and keys stay the same)
  refresh-models  Update cached model lists ${pc.dim('[Phase 1.2]')}
  usage       Check plan usage for signed-in accounts now (--saved: last reading, no network)
  trust-certs Trust this computer's certificates, for company servers behind a VPN (off by default)`;
}


function providerLabel(name: string, modelCount: number, enabled: boolean): string {
  return `${fmtEnabledStar(enabled)} ${fmtProvider(name)} ${pc.dim(`(${modelCount} model${modelCount === 1 ? '' : 's'})`)}`;
}

export async function runProvidersImport(): Promise<number> {
  const registry = loadRegistry();
  const hasExisting = registry.providers.length > 0;

  const resolveConflict = hasExisting
    ? async (ctx: ImportConflictContext): Promise<ImportConflictChoice> => {
        printImportConflictPanel(ctx.existing.name, ctx.existingKeyHint, ctx.incomingKeyHint);
        const choice = await p.select({
          message: 'Which configuration should we keep?',
          options: [
            { value: 'keep', label: pc.cyan('Keep mine'), hint: 'Leave your current relay-ai config unchanged' },
            { value: 'import', label: pc.cyan('Use imported'), hint: 'Replace with OpenCode settings and refresh models' },
            { value: 'skip', label: pc.dim('Skip this provider'), hint: '' },
          ],
        });
        if (p.isCancel(choice)) return 'skip' as ImportConflictChoice;
        return choice as ImportConflictChoice;
      }
    : undefined;

  const spinner = p.spinner();
  spinner.start('Importing from OpenCode...');
  const result = await importFromOpencode({ resolveConflict });
  spinner.stop('');

  if (result.error) {
    p.log.error(result.error);
    return 1;
  }

  if (result.imported.length === 0 && result.skipped.length === 0) {
    p.log.warn('No configured providers found in OpenCode.');
    p.log.info('Add providers in OpenCode first, or use relay-ai providers add.');
    return 0;
  }

  if (result.authFileWarning) {
    p.log.warn(result.authFileWarning);
  }

  const importedNames = result.imported.map(pr => pr.name).join(', ');
  const modelTotal = result.imported.reduce((n, pr) => n + (pr.modelsCache?.models.length ?? 0), 0);
  const credNote = result.oauthImported > 0
    ? ` (${result.oauthImported} via OAuth)`
    : '';
  p.log.success(
    `Imported ${importedNames} — ${modelTotal} model${modelTotal === 1 ? '' : 's'}, `
    + `${result.keysSaved} credential${result.keysSaved === 1 ? '' : 's'} saved to Keychain${credNote}.`,
  );

  if (result.skipped.length > 0) {
    for (const s of result.skipped) {
      const reason =
        s.reason === 'user-skipped' ? 'skipped by you'
        : s.reason === 'conflict-kept' ? 'kept your existing config'
        : s.reason === 'oauth-no-token' ? 'OAuth provider in OpenCode but not signed in — run relay-ai providers auth'
        : s.reason === 'no-api-key' ? 'API key is not available to import — use relay-ai providers add'
        : s.reason === 'manual-only' ? 'uses gcloud/AWS credentials — not importable via API key'
        : s.reason === 'placeholder-key' ? 'placeholder API key — provider not imported'
        : s.reason === 'invalid-key' ? 'API key failed verification — provider not imported'
        : s.reason === 'credential-save-failed' ? 'could not save credential — provider not imported'
        : s.reason;
      p.log.warn(`Skipped ${s.name} (${s.id}): ${reason}`);
    }
  }

  if (result.keysSkipped.length > 0) {
    for (const k of result.keysSkipped) {
      if (k.detail) {
        p.log.info(`${k.name} (${k.id}): ${k.detail}`);
      }
    }
  }

  if (result.imported.length > 0) {
    const refreshSpinner = p.spinner();
    refreshSpinner.start('Fetching model capabilities from providers...');
    const registry = loadRegistry();
    await refreshProviderModelsBatch(result.imported,
      async pr => resolveProviderCredential(pr.id, pr.authRef), registry);
    refreshSpinner.stop('Model capabilities refreshed.');
  }

  return 0;
}

/**
 * Signing in again overwrites that account's stored login, so say which one before doing it.
 * Only in an interactive terminal (scripts must never hang), and only when a login exists.
 */
async function confirmReplaceSignIn(providerId: string): Promise<boolean> {
  if (!process.stdin.isTTY) return true;
  const target = loadRegistry().providers.find(
    pr => pr.id === toOAuthRegistryId(providerId) && pr.authType === 'oauth',
  );
  if (!target || !(await readStoredOAuthCredential(target.authRef))) return true;
  const account = await readOAuthAccountLabel(target);
  const answer = await p.confirm({
    message: `Replace the sign-in for "${target.name}"${account ? ` (${account})` : ''}? `
      + 'The current login will be overwritten. Choose "Add another account" instead to keep it.',
    initialValue: false,
  });
  return !p.isCancel(answer) && answer === true;
}

export async function runProvidersAuth(
  providerId: string,
  method?: ProviderAuthMethod,
  opts: { addAccount?: boolean } = {},
): Promise<number> {
  try {
    if (!opts.addAccount && !(await confirmReplaceSignIn(providerId))) {
      p.cancel('Cancelled.');
      return 0;
    }
    const result = await authenticateProvider(providerId, { method, ...(opts.addAccount ? { addAccount: true } : {}) });
    p.log.success(`Signed in to ${result.registryProvider.name} — credential saved to Keychain.`);
    return 0;
  } catch (err) {
    if (err instanceof Error && err.message === 'Cancelled') {
      p.cancel('Cancelled.');
      return 0;
    }
    p.log.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

export async function runProvidersRefreshModels(providerId?: string): Promise<number> {
  const resolveKey = async (provider: import('./registry/types.js').RegistryProvider) =>
    resolveProviderCredential(provider.id, provider.authRef);

  if (providerId) {
    const registry = loadRegistry();
    const provider = registry.providers.find(p => p.id === providerId);
    if (!provider) {
      p.log.error(`Provider not found: ${providerId}`);
      return 1;
    }
    const spinner = p.spinner();
    spinner.start(`Refreshing ${provider.name}...`);
    const key = await resolveRefreshCredential(provider, async p =>
      resolveProviderCredential(p.id, p.authRef),
    );
    const result = await refreshProviderModels(providerId, key);
    spinner.stop('');
    if (result.skipped) {
      const countNote = result.modelCount ? ` (${result.modelCount} cached models kept)` : '';
      p.log.warn(`${result.name}: ${result.reason}${countNote}`);
      return 0;
    }
    if (!result.ok) {
      p.log.error(`${result.name}: ${result.reason ?? 'Refresh failed.'}`);
      return 1;
    }
    const diff = result.previousModelCount === undefined
      ? 0
      : (result.modelCount ?? 0) - result.previousModelCount;
    const diffStr = result.previousModelCount === undefined
      ? ''
      : diff > 0 ? ` (+${diff})` : diff < 0 ? ` (${diff})` : '';
    p.log.success(`${result.name}: ${result.modelCount} model${result.modelCount === 1 ? '' : 's'} updated${diffStr}.`);
    if (result.notice) {
      p.log.info(result.notice);
    }
    if (result.reason) {
      p.log.warn(result.reason);
    }
    return 0;
  }

  const spinner = p.spinner();
  spinner.start('Refreshing model lists...');
  const { refreshed } = await refreshAllProviderModels(resolveKey);
  spinner.stop('');

  const ok = refreshed.filter(r => r.ok && !r.skipped);
  const skipped = refreshed.filter(r => r.skipped);
  const failed = refreshed.filter(r => !r.ok);

  if (ok.length > 0) {
    p.log.success(`Updated ${ok.length} provider${ok.length === 1 ? '' : 's'}.`);
    for (const r of ok) {
      const diff = r.previousModelCount === undefined
        ? 0
        : (r.modelCount ?? 0) - r.previousModelCount;
      const diffStr = r.previousModelCount === undefined
        ? ''
        : diff > 0 ? ` (+${diff})` : diff < 0 ? ` (${diff})` : '';
      p.log.info(`  ${r.name}: ${r.modelCount} model${r.modelCount === 1 ? '' : 's'}${diffStr}`);
      if (r.notice) {
        p.log.info(`  ${r.notice}`);
      }
      if (r.reason) {
        p.log.warn(`  ${r.reason}`);
      }
    }
  }
  for (const r of skipped) {
    const countNote = r.modelCount ? ` (${r.modelCount} cached models kept)` : '';
    p.log.warn(`Skipped ${r.name}: ${r.reason}${countNote}`);
  }
  for (const r of failed) {
    p.log.error(`${r.name}: ${r.reason ?? 'Refresh failed.'}`);
  }
  return failed.length > 0 ? 1 : 0;
}

export async function runProvidersList(): Promise<number> {
  const entries = await resolveProvidersForDisplay();
  if (entries.length === 0) {
    p.log.info('No providers configured. Run relay-ai providers add or import.');
    return 0;
  }

  console.log('');
  for (const entry of entries) {
    const status = entry.enabled ? pc.green('●') : pc.dim('○');
    console.log(
      `  ${status} ${pc.bold(entry.name)} ${pc.dim(`(${entry.id})`)} — `
      + `${entry.modelCount} model${entry.modelCount === 1 ? '' : 's'}, auth: ${entry.authLabel}`,
    );
  }
  console.log('');
  return 0;
}


async function pickTemplateFromCatalog(): Promise<ProviderTemplate | null> {
  while (true) {
    const registry = loadRegistry();
    const configuredIds = new Set(registry.providers.map(p => p.id));
    const templates = listAddableTemplates(configuredIds);
    if (templates.length === 0) return null;

    const method = await p.select({
      message: `Choose a provider (${templates.length} available)`,
      options: [
        { value: 'search', label: 'Search providers', hint: 'e.g. gro, mistral, together' },
        { value: 'browse', label: 'Browse all providers', hint: 'Scroll the full list' },
        { value: 'back', label: 'Back', hint: '' },
      ],
    });
    if (p.isCancel(method) || method === 'back') return null;

    if (method === 'browse') {
      const options = templates.map(t => ({
        value: t.id,
        label: t.name,
        hint: t.npm,
      }));
      const picked = await p.select({ message: 'Select a provider', options });
      if (p.isCancel(picked)) continue;
      const template = templates.find(t => t.id === picked);
      if (template) return template;
      continue;
    }

    const searchInput = await p.text({
      message: 'Search providers:',
      placeholder: 'e.g. groq, mistral, openrouter',
    });
    if (p.isCancel(searchInput)) continue;

    const query = String(searchInput);
    const matched = filterTemplates(templates, query);
    if (matched.length === 0) {
      const alreadyAdded = filterTemplates(listSupportedTemplates(), query).filter(t => configuredIds.has(t.id));
      if (alreadyAdded.length > 0) {
        p.log.info(`Already configured: ${alreadyAdded.map(t => t.name).join(', ')}`);
      } else {
        p.log.warn('No providers match — try a different search');
      }
      continue;
    }

    const options = matched.map(t => ({
      value: t.id,
      label: t.name,
      hint: t.npm,
    }));
    const picked = await p.select({
      message: matched.length === 1 ? 'Match found' : `Select provider (${matched.length} matches)`,
      options,
    });
    if (p.isCancel(picked)) continue;
    const template = matched.find(t => t.id === picked);
    if (template) return template;
  }
}

function hasApiAndOAuth(template: ProviderTemplate): boolean {
  const methods = template.authMethods ?? [template.authType];
  return methods.includes('api') && methods.includes('oauth');
}

/** Ask before turning on OS-certificate trust; applies it for this run and saves the choice. */
async function offerTrustSystemCerts(): Promise<boolean> {
  if (!isSystemCaSupported() || isSystemCaActive()) return false;
  p.log.warn(TRUST_SYSTEM_CERTS_NOTICE);
  const yes = await p.confirm({
    message: "Trust this computer's certificates and try again?",
    initialValue: false,
  });
  if (p.isCancel(yes) || !yes) return false;
  const applied = applySystemCaTrust();
  if (!applied.ok) {
    p.log.error(applied.reason ?? 'Could not trust system certificates.');
    return false;
  }
  setTrustSystemCertificates(true);
  p.log.info('Saved. Turn it off any time: relay-ai providers trust-certs off');
  return true;
}

async function runProvidersTrustCerts(mode: 'on' | 'off' | 'status'): Promise<number> {
  if (mode === 'status') {
    const saved = getTrustSystemCertificates();
    p.log.info(`Trust this computer's certificates: ${saved ? 'ON' : 'OFF'}${!saved && isSystemCaActive() ? ' (active for this run via NODE_USE_SYSTEM_CA)' : ''}`);
    return 0;
  }
  if (mode === 'off') {
    revertSystemCaTrust();
    setTrustSystemCertificates(false);
    p.log.success("Certificate trust is OFF. Relay trusts only its built-in certificate list.");
    return 0;
  }
  if (!isSystemCaSupported()) {
    p.log.error(`This Node version (${process.version}) cannot do this at runtime. Update Node to 22.19 or newer, or start Relay with NODE_USE_SYSTEM_CA=1.`);
    return 1;
  }
  p.log.warn(TRUST_SYSTEM_CERTS_NOTICE);
  const yes = await p.confirm({ message: 'Turn it on?', initialValue: false });
  if (p.isCancel(yes) || !yes) {
    p.cancel('Cancelled. Nothing changed.');
    return 0;
  }
  const applied = applySystemCaTrust();
  if (!applied.ok) {
    p.log.error(applied.reason ?? 'Could not trust system certificates.');
    return 1;
  }
  setTrustSystemCertificates(true);
  p.log.success("Certificate trust is ON. Turn it off any time: relay-ai providers trust-certs off");
  return 0;
}

function showProviderAddFailure(error: string | undefined, hint: string | undefined, fallback: string): void {
  printPanel(pc.red('Provider was not added'), [
    pc.white(error ?? fallback),
    pc.dim('No changes were saved.'),
    ...(hint ? [pc.white(hint)] : []),
  ]);
}

async function runDualAuthTemplateFlow(
  template: ProviderTemplate,
  existing?: RegistryProvider,
): Promise<number> {
  const method = await p.select({
    message: existing
      ? `Change ${template.name} authentication`
      : `How would you like to connect to ${template.name}?`,
    options: [
      {
        value: 'api',
        label: 'Use an API key',
        hint: existing?.authType === 'api' ? 'Replace the current API key' : 'Use your ClinePass API key',
      },
      {
        value: 'oauth',
        label: 'Sign in with ClinePass',
        hint: 'One-time device code; uses your ClinePass account',
      },
      { value: 'back', label: 'Back', hint: '' },
    ],
  });
  if (p.isCancel(method) || method === 'back') return 0;

  if (method === 'oauth') {
    return runProvidersAuth(template.id);
  }

  if (template.signupUrl) {
    printPanel(fmtProvider(template.name), [
      `${pc.white('Get an API key at:')} ${fmtUrl(template.signupUrl)}`,
    ]);
  }

  const apiKeyInput = await p.password({
    message: `Paste your ${template.name} API key:`,
    validate: value => value.trim() ? undefined : 'Key cannot be empty',
  });
  if (p.isCancel(apiKeyInput)) {
    p.cancel('Cancelled.');
    return 0;
  }

  const apiKey = String(apiKeyInput).trim();
  if (!apiKey) {
    showProviderAddFailure('Key cannot be empty.', undefined, 'Could not add provider.');
    return 1;
  }

  const spinner = p.spinner();
  spinner.start(`Testing connection to ${template.name}...`);
  const result = await addProviderFromTemplate(template, apiKey, {
    replaceExisting: Boolean(existing),
  });
  spinner.stop('');

  if (!result.added) {
    showProviderAddFailure(result.error, result.hint, 'Could not add provider.');
    return 1;
  }

  logConnected(template.name, result.modelCount ?? 0);
  return 0;
}

async function runTemplateAddFlow(templateId?: string, opts: { addAccount?: boolean } = {}): Promise<number> {
  const addAccount = opts.addAccount === true;
  // A second account may be added for a provider that is already configured.
  const addable = addAccount
    ? listAccountTemplates()
    : listAddableTemplates(loadRegistry().providers.map(p => p.id));
  if (templateId && !addable.some(t => t.id === templateId)) {
    if (addAccount) {
      p.log.error(`'${templateId}' does not support a second account.`);
      p.log.info('Run relay-ai providers add to browse providers.');
    } else {
      p.log.error(`'${templateId}' is not an addable provider, or it is already configured.`);
      p.log.info('Run relay-ai providers list to see configured providers, or relay-ai providers add to browse.');
    }
    return 1;
  }
  if (addable.length === 0) {
    p.log.info('All catalog providers are already configured.');
    return 0;
  }

  const template = templateId ? addable.find(t => t.id === templateId)! : await pickTemplateFromCatalog();
  if (!template) return 0;

  if (hasApiAndOAuth(template)) {
    return runDualAuthTemplateFlow(template);
  }

  // A second account asks for its own key below; only the first account reuses the global one.
  if (template.modelSource === 'zen-go-api' && !addAccount) {
    const existingKey = await readGlobalOpencodeCredential();
    let apiKey = existingKey;
    if (!apiKey) {
      printPanel(pc.cyan('OpenCode cloud'), [
        `${pc.white('Get an API key at:')} ${fmtUrl('https://opencode.ai/auth')}`,
        `${pc.dim('Uses OpenCode Zen / Go cloud models — not the same as importing from the OpenCode CLI.')}`,
      ]);
      const collected = await resolveOrCollectApiKey(false, false);
      if (!collected) {
        p.cancel('Cancelled.');
        return 0;
      }
      apiKey = collected;
    }
    await migrateGlobalOpencodeCredential();

    const spinner = p.spinner();
    spinner.start(`Adding ${template.name}...`);
    const result = await addOpencodeCloudFromApiKey(apiKey);
    spinner.stop('');

    if (!result.added) {
      p.log.warn(result.error ?? 'OpenCode Zen / Go is already configured.');
      if (result.hint) p.log.info(result.hint);
      return 0;
    }
    if (result.hint) {
      p.log.warn(`Added ${template.name}. ${result.hint}`);
    } else {
      p.log.success(`Added ${template.name} — ${fmtCount(result.modelCount ?? 0, 'model')} updated.`);
    }
    return 0;
  }

  const setupLines: string[] = [];
  if (template.signupUrl) setupLines.push(`${pc.white('Get an API key at:')} ${fmtUrl(template.signupUrl)}`);
  if (template.setupNote) setupLines.push(pc.white(template.setupNote));
  if (setupLines.length) printPanel(fmtProvider(template.name), setupLines);

  if (template.noApiKey) {
    const spinner = p.spinner();
    spinner.start(`Checking ${template.name} setup and which models your project can use...`);
    const result = await addProviderFromTemplate(template, template.id);
    spinner.stop('');
    if (!result.added) {
      showProviderAddFailure(result.error, result.hint, 'Could not add provider.');
      return 1;
    }
    logConnected(template.name, result.modelCount ?? 0);
    if (result.notice) p.log.info(result.notice);
    return 0;
  }

  let baseUrlOverride: string | undefined;
  if (template.accountIdPrompt) {
    const accountInput = await p.text({
      message: template.accountIdPrompt,
      placeholder: 'e.g. 4ff191dac2d0bd7538cb1c9126594de3',
      validate: v => v.trim() ? undefined : 'Account ID is required',
    });
    if (p.isCancel(accountInput)) return 0;
    const accountId = String(accountInput).trim();
    baseUrlOverride = template.defaultBaseUrl?.replace('{ACCOUNT_ID}', accountId);
  } else if (template.urlPrompt) {
    const urlInput = await p.text({
      message: template.urlPrompt,
      initialValue: template.defaultBaseUrl,
      validate: v => v.trim() ? undefined : 'URL is required',
    });
    if (p.isCancel(urlInput)) return 0;
    baseUrlOverride = String(urlInput).trim();
    
    const usesHttp = /^http:\/\//i.test(baseUrlOverride);
    if (usesHttp) {
      p.log.warn('HTTP is not encrypted. Use it only for trusted local or LAN servers, like Ollama on your own network.');
    }
    const valid = await validateCustomEndpointUrl(baseUrlOverride, { allowInsecureLocal: usesHttp });
    if (!valid.ok) {
      p.log.error(valid.error ?? 'Invalid URL');
      if (valid.hint) p.log.info(valid.hint);
      return 1;
    }
  }

  const apiKeyMsg = template.anonymousFreeModels
    ? `API key (leave empty to use free models only):`
    : template.apiKeyOptional
    ? `API key (leave empty for local servers without auth):`
    : `Paste your ${template.name} API key:`;

  const apiKeyInput = await p.password({
    message: apiKeyMsg,
    validate: val => template.apiKeyOptional ? undefined : (val.trim() ? undefined : 'Key cannot be empty'),
  });
  if (p.isCancel(apiKeyInput)) {
    p.cancel('Cancelled.');
    return 0;
  }
  
  const rawKey = String(apiKeyInput).trim();
  const apiKey = template.apiKeyOptional && !rawKey && !template.anonymousFreeModels ? template.id : rawKey;

  const spinner = p.spinner();
  spinner.start(`Testing connection to ${template.name}...`);
  const addOptions = { baseUrl: baseUrlOverride, ...(addAccount ? { addAccount: true } : {}) };
  let result = await addProviderFromTemplate(template, apiKey, addOptions);
  spinner.stop('');
  if (!result.added && result.code === UNTRUSTED_CERTIFICATE_CODE) {
    p.log.error(result.error ?? 'Certificate not trusted.');
    if (await offerTrustSystemCerts()) {
      spinner.start(`Testing connection to ${template.name}...`);
      result = await addProviderFromTemplate(template, apiKey, addOptions);
      spinner.stop('');
    }
  }

  if (!result.added) {
    showProviderAddFailure(result.error, result.hint, 'Could not add provider.');
    return 1;
  }

  logConnected(result.addedNames?.join(' + ') ?? result.provider?.name ?? template.name, result.modelCount ?? 0);
  return 0;
}


async function runCustomEndpointAddFlow(): Promise<number> {
  const kindChoice = await p.select({
    message: 'Custom server type',
    options: [
      {
        value: 'openai',
        label: 'Works with most AI services',
        hint: 'OpenAI-compatible API (Together, vLLM, Ollama, …)',
      },
      {
        value: 'anthropic',
        label: 'Claude-style API servers',
        hint: 'Anthropic-compatible /v1/messages passthrough',
      },
      { value: 'back', label: 'Back', hint: '' },
    ],
  });
  if (p.isCancel(kindChoice) || kindChoice === 'back') return 0;

  const displayName = await p.text({
    message: 'Display name:',
    placeholder: 'My Work LLM',
    validate: v => v.trim() ? undefined : 'Name is required',
  });
  if (p.isCancel(displayName)) return 0;

  const baseUrl = await p.text({
    message: 'Base URL:',
    placeholder: kindChoice === 'openai' ? 'https://api.together.xyz/v1' : 'https://api.anthropic.com',
    validate: v => v.trim() ? undefined : 'URL is required',
  });
  if (p.isCancel(baseUrl)) return 0;

  const usesHttp = /^http:\/\//i.test(String(baseUrl).trim());
  let allowInsecureHttp = false;
  if (usesHttp) {
    p.log.warn('HTTP is not encrypted. Only use it for a trusted local or LAN server, like Ollama on your own network.');
    const allowLocal = await p.confirm({
      message: 'Allow insecure HTTP for this local/LAN server?',
      initialValue: true,
    });
    if (p.isCancel(allowLocal)) return 0;
    allowInsecureHttp = allowLocal === true;
  }

  const apiKey = await p.password({
    message: 'API key (leave empty for local servers without auth):',
  });
  if (p.isCancel(apiKey)) return 0;

  const wantsHeaders = await p.confirm({
    message: 'Does this endpoint need extra custom headers? (e.g. a plan/auth-tracking header)',
    initialValue: false,
  });
  if (p.isCancel(wantsHeaders)) return 0;

  const headers: Record<string, string> = {};
  if (wantsHeaders) {
    for (;;) {
      const headerLine = await p.text({
        message: 'Header (leave empty when done):',
        placeholder: 'X-Plan: coding',
      });
      if (p.isCancel(headerLine)) return 0;
      const trimmed = String(headerLine).trim();
      if (!trimmed) break;
      const idx = trimmed.indexOf(':');
      if (idx < 1) {
        p.log.warn('Use the format "Name: Value" — skipped.');
        continue;
      }
      const name = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim();
      if (name) headers[name] = value;
    }
  }

  const addInput = {
    displayName: String(displayName).trim(),
    baseUrl: String(baseUrl).trim(),
    apiKey: String(apiKey ?? '').trim(),
    kind: kindChoice as 'openai' | 'anthropic',
    allowInsecureLocal: allowInsecureHttp,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
  };

  const spinner = p.spinner();
  spinner.start('Testing connection...');
  let attempt: Parameters<typeof addCustomEndpointProvider>[0] = addInput;
  let result = await addCustomEndpointProvider(attempt);
  spinner.stop('');

  if (!result.added && result.duplicateOf) {
    const addAnyway = await p.confirm({
      message: `You already have a backend with the same URL, key and headers (${result.duplicateOf}). Add another?`,
      initialValue: false,
    });
    if (p.isCancel(addAnyway) || !addAnyway) {
      p.cancel('Cancelled.');
      return 0;
    }
    spinner.start('Testing connection...');
    attempt = { ...addInput, confirmDuplicate: true };
    result = await addCustomEndpointProvider(attempt);
    spinner.stop('');
  }

  if (!result.added && result.code === UNTRUSTED_CERTIFICATE_CODE) {
    p.log.error(result.error ?? 'Certificate not trusted.');
    if (await offerTrustSystemCerts()) {
      spinner.start('Testing connection...');
      result = await addCustomEndpointProvider(attempt);
      spinner.stop('');
    }
  }

  if (!result.added) {
    showProviderAddFailure(result.error, result.hint, 'Could not add custom provider.');
    return 1;
  }

  logConnected(result.provider?.name ?? 'Provider', result.modelCount ?? 0);
  if (result.incomplete) p.log.warn(result.incomplete);
  return 0;
}

async function runCustomEndpointEditFlow(provider: RegistryProvider): Promise<number> {
  const currentHeaders = provider.api.headers ?? {};
  const headerSummary = Object.keys(currentHeaders).length > 0
    ? Object.entries(currentHeaders).map(([k, v]) => `${k}: ${v}`).join(', ')
    : 'none';

  p.log.info(`Base URL: ${provider.api.url ?? '(none)'}\nHeaders: ${headerSummary}`);

  const displayName = await p.text({
    message: 'Display name:',
    initialValue: provider.name,
    validate: v => v.trim() ? undefined : 'Name is required',
  });
  if (p.isCancel(displayName)) { p.cancel('Cancelled.'); return 0; }

  const baseUrl = await p.text({
    message: 'Base URL:',
    initialValue: provider.api.url ?? '',
    validate: v => v.trim() ? undefined : 'URL is required',
  });
  if (p.isCancel(baseUrl)) { p.cancel('Cancelled.'); return 0; }

  const usesHttp = /^http:\/\//i.test(String(baseUrl).trim());
  let allowInsecureHttp = false;
  if (usesHttp) {
    p.log.warn('HTTP is not encrypted. Only use it for a trusted local or LAN server, like Ollama on your own network.');
    const allowLocal = await p.confirm({
      message: 'Allow insecure HTTP for this local/LAN server?',
      initialValue: true,
    });
    if (p.isCancel(allowLocal)) return 0;
    allowInsecureHttp = allowLocal === true;
  }

  const apiKey = await p.password({
    message: 'API key (leave empty to keep the current key):',
  });
  if (p.isCancel(apiKey)) { p.cancel('Cancelled.'); return 0; }

  const editHeaders = await p.confirm({
    message: `Replace custom headers? (current: ${headerSummary})`,
    initialValue: false,
  });
  if (p.isCancel(editHeaders)) { p.cancel('Cancelled.'); return 0; }

  let headers: Record<string, string> | undefined;
  if (editHeaders) {
    headers = {};
    p.log.info('Enter the full header set. Leave the first one empty to remove all headers.');
    for (;;) {
      const headerLine = await p.text({
        message: 'Header (leave empty when done):',
        placeholder: 'X-Plan: coding',
      });
      if (p.isCancel(headerLine)) { p.cancel('Cancelled.'); return 0; }
      const trimmed = String(headerLine).trim();
      if (!trimmed) break;
      const idx = trimmed.indexOf(':');
      if (idx < 1) {
        p.log.warn('Use the format "Name: Value" — skipped.');
        continue;
      }
      const name = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim();
      if (name) headers[name] = value;
    }
  }

  const runUpdate = (saveAnyway: boolean) => updateCustomEndpointProvider({
    providerId: provider.id,
    displayName: String(displayName).trim(),
    baseUrl: String(baseUrl).trim(),
    apiKey: String(apiKey ?? '').trim(),
    headers,
    allowInsecureLocal: allowInsecureHttp,
    saveAnyway,
  });

  const spinner = p.spinner();
  spinner.start('Testing connection...');
  let result = await runUpdate(false);
  spinner.stop('');

  if (!result.updated && result.error === 'Nothing to change.') {
    p.log.info('No changes made.');
    return 0;
  }

  if (!result.updated) {
    showProviderAddFailure(result.error, result.hint, 'Could not update backend.');
    // Only a failed connection test is overridable. A blocked URL, an unknown
    // provider or a credential-store failure can never be saved, so offering
    // "save anyway" there would be a prompt that cannot succeed.
    if (!result.canSaveAnyway) return 1;
    const saveAnyway = await p.confirm({
      message: 'Save these settings anyway? The model list will not be refreshed.',
      initialValue: false,
    });
    if (p.isCancel(saveAnyway) || !saveAnyway) return 1;
    result = await runUpdate(true);
    if (!result.updated) {
      showProviderAddFailure(result.error, result.hint, 'Could not update backend.');
      return 1;
    }
  }

  if (result.modelsStale) {
    p.log.warn(`${result.provider?.name ?? provider.name} saved, but the model list may be out of date.`);
  } else {
    logConnected(result.provider?.name ?? provider.name, result.modelCount ?? 0);
    if (result.incomplete) p.log.warn(result.incomplete);
  }
  return 0;
}

export async function runProvidersAdd(templateId?: string, opts: { addAccount?: boolean } = {}): Promise<number> {
  if (templateId) return runTemplateAddFlow(templateId, opts);
  const registry = loadRegistry();
  const hasOpencode = findOpencodeBinary() !== null;

  const options: Array<{ value: string; label: string; hint: string }> = [];
  const addableTemplates = listAddableTemplates(registry.providers.map(p => p.id));
  if (addableTemplates.length > 0) {
    options.push({
      value: 'templates',
      label: 'Add Groq, Mistral, Together AI, …',
      hint: `${addableTemplates.length} provider${addableTemplates.length === 1 ? '' : 's'} available`,
    });
  }
  options.push({
    value: 'custom',
    label: 'Custom server (Advanced)',
    hint: 'OpenAI-compatible or Claude-style API URL',
  });
  options.push({
    value: 'import',
    label: 'Import providers from OpenCode CLI',
    hint: hasOpencode ? 'Import Groq, OpenAI, etc. from your OpenCode config' : 'Requires OpenCode CLI',
  });

  const choice = await p.select({ message: 'Add a provider', options });
  if (p.isCancel(choice)) {
    p.cancel('Cancelled.');
    return 0;
  }

  if (choice === 'import') {
    if (!hasOpencode) {
      p.log.error('OpenCode CLI not found. Install from https://opencode.ai');
      return 1;
    }
    return runProvidersImport();
  }
  if (choice === 'templates') return runTemplateAddFlow();
  if (choice === 'custom') return runCustomEndpointAddFlow();
  return 0;
}

export async function runProvidersRename(id: string, name: string): Promise<number> {
  const result = renameProvider(id, name);
  if (!result.renamed) {
    p.log.error(result.error ?? `Could not rename ${id}`);
    return 1;
  }
  p.log.success(`Renamed ${id} to "${result.name}".`);
  return 0;
}

async function runProviderRenamePrompt(provider: RegistryProvider): Promise<number> {
  const name = await p.text({
    message: 'New display name',
    initialValue: provider.name,
    validate: value => validateProviderName(value ?? '') ?? undefined,
  });
  if (p.isCancel(name)) return 0;
  return runProvidersRename(provider.id, String(name));
}

export async function runProvidersRemove(id: string, interactive = false): Promise<number> {
  const registry = loadRegistry();
  const provider = registry.providers.find(pr => pr.id === id);
  if (!provider) {
    p.log.error(`Provider not found: ${id}`);
    return 1;
  }

  if (interactive) {
    const confirm = await p.confirm({
      message: `Remove ${provider.name} (${id})?`,
      initialValue: false,
    });
    if (p.isCancel(confirm) || !confirm) {
      p.cancel('Cancelled.');
      return 0;
    }
  }

  const result = await removeProviderFromRegistry(id);
  if (!result.removed) {
    p.log.error(result.error ?? `Could not remove ${id}`);
    return 1;
  }

  p.log.success(`Removed ${result.name ?? id}.`);
  if (result.credentialDeleted) {
    p.log.info('Provider API key removed from Keychain.');
  }
  return 0;
}

async function runOpenCodeCloudDetail(): Promise<'back'> {
  const registry = loadRegistry();
  const routes = registry.providers.filter(provider => ['zen', 'go'].includes(providerKind(provider.id)));
  printCloudProviderPanel('OpenCode Zen / Go');
  if (routes.length === 0) return 'back';

  const choice = await p.select({
    message: 'Manage an OpenCode catalog',
    options: [
      ...routes.map(provider => ({
        value: provider.id,
        label: provider.name,
        hint: `${provider.modelsCache?.models.length ?? 0} cached models`,
      })),
      { value: 'back', label: 'Back', hint: '' },
    ],
  });
  if (!p.isCancel(choice) && choice !== 'back') {
    await runProviderDetail(String(choice));
  }
  return 'back';
}

export function providerHubChoiceValue(entry: ProviderDisplayEntry): string {
  return `provider:${entry.id}`;
}

async function runProviderDetail(id: string): Promise<'back' | 'removed' | 'failed'> {
  const registry = loadRegistry();
  const provider = registry.providers.find(pr => pr.id === id);
  if (!provider) return 'back';

  const modelCount = getAgentProviderModels(provider).length;
  const authLabel = formatRegistryAuthLabel(provider);
  printProviderDetailPanel(provider.name, modelCount, authLabel, await readOAuthAccountLabel(provider));
  const template = getTemplateById(provider.templateId) ?? getTemplateById(id);
  const hasDualAuth = template ? hasApiAndOAuth(template) : false;

  const vertex = isVertexAnthropicProvider(provider);
  const detailOptions: Array<{ value: string; label: string; hint?: string }> = [];
  if (vertex) {
    detailOptions.push(
      { value: 'vertex-add', label: 'Add a model', hint: 'Test a model ID on your Vertex project, then save it' },
      { value: 'vertex-remove', label: 'Remove models', hint: 'From ~/.relay-ai/vertex-models.json' },
      { value: 'vertex-check', label: 'Check model access', hint: 'Drop models your project refuses; add newly allowed ones' },
    );
    if (hasCustomVertexModels()) {
      detailOptions.push({ value: 'vertex-reset', label: "Reset to Relay's latest model list", hint: 'Follows future Relay updates' });
    }
  }
  if (!vertex && supportsManualModels(provider) && provider.enabled) {
    detailOptions.push({ value: 'add-model', label: 'Add model manually', hint: 'Test an exact model ID, then save it' });
  }
  if (provider.manualModels?.length) {
    detailOptions.push({ value: 'remove-model', label: 'Remove manual model', hint: 'Keep discovered models' });
  }
  if (modelCount > 0) {
    detailOptions.push({
      value: 'browse',
      label: 'Browse models',
      hint: `Search or browse ${modelCount} model${modelCount === 1 ? '' : 's'}`,
    });
    detailOptions.push({
      value: 'model-context',
      label: 'Test a model / set context size',
      hint: 'Measure the context separately, or type a size yourself',
    });
  }
  if (getProviderModels(provider).length || Object.keys(provider.modelDisplayNameOverrides ?? {}).length) {
    detailOptions.push({ value: 'model-display-name', label: 'Edit model display name', hint: 'Set or reset a label for this account' });
  }
  // Vertex reads its list live from vertex-models.json; there is nothing to fetch.
  if (!vertex) {
    detailOptions.push({
      value: 'refresh',
      label: 'Refresh model list',
      hint: 'Fetch latest models from the provider API',
    });
  }
  if (hasDualAuth && template) {
    detailOptions.push({
      value: 'change-auth',
      label: 'Change authentication (API/OAuth)',
      hint: 'Switch between a ClinePass API key and account sign-in',
    });
  } else if (supportsNativeOAuth(providerKind(id)) || provider.authType === 'oauth') {
    detailOptions.push({
      value: 'auth',
      label: 'Sign in again (OAuth)',
      hint: 'Refresh OAuth tokens or switch accounts',
    });
  }
  if (provider.authType === 'oauth' && supportsAdditionalOAuthAccounts(providerKind(id))) {
    detailOptions.push({
      value: 'add-account',
      label: 'Add another account',
      hint: 'Sign in with a different account; it appears as a separate provider you can rename',
    });
  }
  if (provider.authType !== 'oauth' && !customEndpointKind(provider)) {
    const keyTemplate = getTemplateById(provider.templateId);
    if (keyTemplate && supportsAdditionalApiAccounts(keyTemplate)) {
      detailOptions.push({
        value: 'add-account',
        label: 'Add another account',
        hint: ['zen', 'go'].includes(providerKind(id))
          ? 'Add a second OpenCode key; it adds a numbered Zen + Go pair you can rename'
          : 'Add a second API key; it appears as a separate provider you can rename',
      });
    }
  }
  const editableCustomKind = customEndpointKind(provider);
  if (editableCustomKind) {
    detailOptions.push({
      value: 'edit-custom',
      label: 'Edit backend settings',
      hint: 'Name, base URL, API key, headers',
    });
  } else if (!template?.noApiKey && provider.authType !== 'oauth' && provider.authRef.startsWith('keyring:')) {
    detailOptions.push({
      value: 'change-key',
      label: 'Change API key',
      hint: 'Test a new key and optionally replace the stored key',
    });
  }
  detailOptions.push(
    { value: 'rename', label: 'Rename provider', hint: 'Change the name shown in pickers (keys and favorites are unaffected)' },
    {
      value: 'toggle',
      label: provider.enabled ? 'Disable provider' : 'Enable provider',
      hint: provider.enabled ? 'Hide from relay-ai claude picker' : 'Show in relay-ai claude picker',
    },
    { value: 'remove', label: 'Remove provider', hint: 'Delete from registry and Keychain when safe' },
    { value: 'back', label: 'Back', hint: '' },
  );

  const action = await p.select({
    message: 'What would you like to do?',
    options: detailOptions,
  });
  if (p.isCancel(action) || action === 'back') return 'back';

  if (action === 'vertex-add') return (await runVertexModelAddFlow()) === 0 ? 'back' : 'failed';
  if (action === 'vertex-remove') return (await runVertexModelRemoveFlow()) === 0 ? 'back' : 'failed';
  if (action === 'vertex-check') return (await runVertexModelAccessFlow()) === 0 ? 'back' : 'failed';
  if (action === 'vertex-reset') return (await runVertexModelResetFlow()) === 0 ? 'back' : 'failed';
  if (action === 'add-model') return (await runManualModelAddFlow(provider)) === 0 ? 'back' : 'failed';
  if (action === 'remove-model') return (await runManualModelRemoveFlow(provider)) === 0 ? 'back' : 'failed';

  if (action === 'model-display-name') {
    await runModelDisplayNameMenu(provider);
    return 'back';
  }

  if (action === 'model-context') {
    const cachedModels = getAgentProviderModels(provider);
    const localModels = cachedModels
      .map(m => cachedModelToLocal(m, provider))
      .filter((m): m is NonNullable<typeof m> => m !== null);
    const picked = await browseAllModels({ id: provider.id, name: provider.name, apiKey: '', models: localModels }, loadPreferences());
    if (picked && typeof picked === 'object') await runModelContextMenu(provider.id, picked);
    return 'back';
  }

  if (action === 'browse') {
    const cachedModels = getAgentProviderModels(provider);
    const localModels = cachedModels
      .map(m => cachedModelToLocal(m, provider))
      .filter((m): m is NonNullable<typeof m> => m !== null);
    const localProvider: LocalProvider = {
      id: provider.id,
      name: provider.name,
      apiKey: '',
      models: localModels,
    };
    await browseAllModels(localProvider, loadPreferences());
    return 'back';
  }

  if (action === 'refresh') {
    return (await runProvidersRefreshModels(id)) === 0 ? 'back' : 'failed';
  }

  if (action === 'edit-custom') {
    return (await runCustomEndpointEditFlow(provider)) === 0 ? 'back' : 'failed';
  }

  if (action === 'change-key') {
    return (await runProviderApiKeyChange(provider)) === 0 ? 'back' : 'failed';
  }

  if (action === 'change-auth' && template) {
    return (await runDualAuthTemplateFlow(template, provider)) === 0 ? 'back' : 'failed';
  }

  if (action === 'auth') {
    return (await runProvidersAuth(id)) === 0 ? 'back' : 'failed';
  }

  if (action === 'add-account') {
    const code = provider.authType === 'oauth'
      ? await runProvidersAuth(providerKind(id), undefined, { addAccount: true })
      : await runTemplateAddFlow(provider.templateId, { addAccount: true });
    return code === 0 ? 'back' : 'failed';
  }

  if (action === 'rename') {
    return (await runProviderRenamePrompt(provider)) === 0 ? 'back' : 'failed';
  }

  if (action === 'toggle') {
    const result = toggleProviderEnabled(id);
    if (result.toggled) {
      p.log.success(`${provider.name} ${result.enabled ? 'enabled' : 'disabled'}.`);
    }
    return 'back';
  }

  const code = await runProvidersRemove(id, true);
  return code === 0 ? 'removed' : 'failed';
}

/** "128K", "1.5M", "40960" → tokens; undefined when it is not a size. */
async function runModelDisplayNameMenu(provider: RegistryProvider): Promise<void> {
  const stored = getProviderModels(provider);
  const storedIds = new Set(stored.map(model => model.id));
  const entries = [
    ...stored,
    ...Object.keys(provider.modelDisplayNameOverrides ?? {}).filter(id => !storedIds.has(id))
      .map(id => ({ id, name: id, brand: 'Unavailable' })),
  ];
  const picked = await browseAllModels({
    id: provider.id,
    name: provider.name,
    apiKey: '',
    models: entries.map(model => ({
      id: model.id, name: model.name, brand: model.brand ?? '', family: '',
      modelFormat: 'openai', upstreamModelId: model.id,
      customDisplayName: getModelDisplayNameOverride(provider, model.id),
    })),
  }, loadPreferences());
  if (!picked || typeof picked !== 'object') return;
  const current = getModelDisplayNameOverride(provider, picked.id);
  const known = storedIds.has(picked.id);
  const action = await p.select({
    message: `${provider.name} (${provider.id}) · ${picked.id}`,
    options: [
      ...(known ? [{ value: 'set', label: 'Set display name', hint: `Original: ${picked.name || picked.id}` }] : []),
      ...(current ? [{ value: 'reset', label: 'Reset to original', hint: `Current: ${current}` }] : []),
      { value: 'back', label: 'Go back' },
    ],
  });
  if (p.isCancel(action) || action === 'back') return;
  let value: string | null = null;
  if (action === 'set') {
    const entered = await p.text({
      message: `Display name (original: ${picked.name || picked.id})`,
      initialValue: current ?? (picked.name || picked.id),
      validate: name => normalizeModelDisplayName(name) ? undefined
        : `Enter 1–${MODEL_DISPLAY_NAME_MAX_LENGTH} characters without line breaks or control characters.`,
    });
    if (p.isCancel(entered)) return;
    value = entered;
  }
  const result = setModelDisplayNameOverride(provider.id, picked.id, value);
  if (result.ok) p.log.success(value === null ? 'Display name reset.' : 'Display name saved. Reopen running clients to see the updated catalog.');
  else p.log.error(result.error);
}

export function parseContextSizeInput(text: string): number | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)\s*([km])?\s*$/i.exec(text);
  if (!match) return undefined;
  const unit = match[2]?.toLowerCase();
  const value = Math.round(Number(match[1]) * (unit === 'm' ? 1_000_000 : unit === 'k' ? 1_000 : 1));
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function contextLabel(providerId: string, model: { id: string; contextWindow?: number }): string {
  const source = loadRegistry().providers.find(p => p.id === providerId)?.contextWindowOverrides?.[model.id]?.source;
  const size = model.contextWindow ? fmtContextWindow(model.contextWindow) : pc.dim('unknown');
  return source ? `${size} ${pc.dim(`(${source === 'user' ? 'manual' : 'measured'})`)}` : size;
}

async function runModelContextMenu(providerId: string, model: LocalProviderModel): Promise<void> {
  let current = model;
  for (;;) {
    const hasOverride = Boolean(loadRegistry().providers.find(p => p.id === providerId)?.contextWindowOverrides?.[current.id]);
    const choice = await p.select({
      message: `${current.name || current.id} · context ${contextLabel(providerId, current)}`,
      options: [
        { value: 'test', label: 'Test model', hint: '1 small request; response + tool check, no retries' },
        { value: 'set', label: 'Set context size', hint: 'e.g. 128K or 1M' },
        ...(hasOverride ? [{ value: 'reset', label: 'Reset context size', hint: "Go back to the provider's size" }] : []),
        { value: 'back', label: 'Back', hint: '' },
      ],
    });
    if (p.isCancel(choice) || choice === 'back') return;

    if (choice === 'test') {
      const spinner = p.spinner();
      spinner.start(`Testing ${current.id}...`);
      const { testModel } = await import('./test-model.js');
      const result = await testModel(providerId, current.id);
      spinner.stop('');
      if (!result.ok) {
        p.log.error(`${current.id}: ${result.error}`);
      } else {
        p.log.success(`${current.id} responded in ${(('latencyMs' in result ? result.latencyMs ?? 0 : 0) / 1000).toFixed(1)}s`);
        p.log.info(result.toolsPassed ? 'Tool calling passed.' : 'Tool calling was not confirmed.');
      }
    } else if (choice === 'set') {
      const entered = await p.text({
        message: 'Context size (K = thousand, M = million)',
        placeholder: '128K',
        validate: value => parseContextSizeInput(String(value ?? '')) === undefined ? 'Enter a size like 128K, 1M or 40960' : undefined,
      });
      if (p.isCancel(entered)) continue;
      const saved = setContextWindowOverride(providerId, current.id, parseContextSizeInput(String(entered))!, 'user');
      if (!saved.ok) p.log.error(saved.error);
      else p.log.success(`Context size set to ${fmtContextWindow(saved.contextWindow ?? undefined)}.`);
    } else if (choice === 'reset') {
      const saved = setContextWindowOverride(providerId, current.id, null);
      if (!saved.ok) p.log.error(saved.error);
      else p.log.success('Context size reset.');
    }

    const provider = loadRegistry().providers.find(p => p.id === providerId);
    const cached = provider ? getProviderModels(provider).find(m => m.id === current.id) : undefined;
    const refreshed = provider && cached ? cachedModelToLocal(cached, provider) : null;
    if (refreshed) current = refreshed;
  }
}

async function runProviderApiKeyChange(provider: RegistryProvider): Promise<number> {
  const entered = await p.password({
    message: `Enter the new API key for ${provider.name}`,
    mask: '•',
  });
  if (p.isCancel(entered)) {
    p.cancel('Cancelled.');
    return 0;
  }
  const key = String(entered).trim();
  if (!key) {
    p.log.warn('API key cannot be empty.');
    return 1;
  }

  const targetAuthRef = preferredRelayCredentialAuthRef(provider.id, provider.authRef);
  let existing = await readStoredProviderCredential(targetAuthRef);
  if (!existing && targetAuthRef !== provider.authRef) {
    existing = await readStoredProviderCredential(provider.authRef);
  }
  if (existing && existing !== key) {
    const confirmed = await p.confirm({
      message: 'A different key is already stored. Replace it?',
      initialValue: false,
    });
    if (p.isCancel(confirmed) || !confirmed) {
      p.log.info('Kept the existing stored key.');
      return 0;
    }
  }

  const registry = loadRegistry();
  const current = registry.providers.find(p => p.id === provider.id);
  if (!current || !sameProviderTarget(current, provider)) {
    p.log.error('Provider was removed or changed. Try again.');
    return 1;
  }
  const spinner = p.spinner();
  spinner.start(`Testing ${provider.name} and refreshing models...`);
  const result = await refreshProviderModels(provider.id, key, registry);
  spinner.stop('');
  // A rejected key can leave discovery "successful" by falling back to cached models.
  if (!result.ok || (result.skipped && resolveModelSource(provider) !== 'manual-only')) {
    p.log.error(`${provider.name}: ${result.reason ?? 'The new key was rejected.'}`);
    return 1;
  }

  const saved = await saveProviderCredential(targetAuthRef, key);
  if (!saved) {
    p.log.error('The new key works, but the credential store was unavailable — key was not saved.');
    return 1;
  }
  p.log.success(`${provider.name}: key updated and ${result.modelCount ?? 0} model${result.modelCount === 1 ? '' : 's'} available.`);
  return 0;
}

export async function runProvidersHub(): Promise<number> {
  const hasOpencode = findOpencodeBinary() !== null;
  let lastOperationFailed = false;

  while (true) {
    const entries = await resolveProvidersForDisplay();
    const options: Array<{ value: string; label: string; hint?: string }> = [
      { value: 'add', label: pc.bold('+ Add a provider'), hint: '' },
    ];

    for (const entry of entries) {
      const hint = entry.id;
      const value = providerHubChoiceValue(entry);
      options.push({
        value,
        label: providerLabel(entry.name, entry.modelCount, entry.enabled),
        hint,
      });
    }

    options.push({ value: 'auth-menu', label: '→ Sign in with OAuth', hint: 'GitHub Copilot · xAI · OpenAI' });
    if (entries.length > 0) {
      options.push({ value: 'refresh-all', label: '↺ Refresh all models', hint: 'Update model lists for all providers' });
    }
    if (hasOpencode) {
      options.push({ value: 'import', label: '→ Import providers from OpenCode CLI', hint: 'One-time import' });
    }
    options.push({ value: 'done', label: 'Done', hint: '' });

    const choice = await p.select({
      message: entries.length > 0 ? 'Your AI providers' : 'Get started',
      options,
    });
    if (p.isCancel(choice) || choice === 'done') {
      return lastOperationFailed ? 1 : 0;
    }
    if (choice === 'add') {
      lastOperationFailed = (await runProvidersAdd()) !== 0;
      continue;
    }
    if (choice === 'import') {
      lastOperationFailed = (await runProvidersImport()) !== 0;
      continue;
    }
    if (choice === 'refresh-all') {
      lastOperationFailed = (await runProvidersRefreshModels()) !== 0;
      continue;
    }
    if (choice === 'auth-menu') {
      const configuredIds = loadRegistry().providers.map(provider => provider.id);
      // First sign-in for providers not set up yet, plus "another account" for the ones that are
      // (and can hold a second account).
      const firstSignIns = listVisibleOAuthTemplates(configuredIds);
      const anotherAccount = listVisibleOAuthTemplates()
        .filter(template => configuredIds.includes(template.id) && supportsAdditionalOAuthAccounts(providerKind(template.id)));
      if (firstSignIns.length === 0 && anotherAccount.length === 0) {
        p.log.info('All visible OAuth providers are already configured.');
        continue;
      }
      const selection = await p.select({
        message: 'Which provider?',
        options: [
          ...firstSignIns.map(template => ({
            value: `new:${template.id}`,
            label: template.name,
            hint: 'device code',
          })),
          ...anotherAccount.map(template => ({
            value: `add:${template.id}`,
            label: `${template.name} — add another account`,
            hint: 'device code',
          })),
        ],
      });
      if (!p.isCancel(selection)) {
        const [mode, templateId] = String(selection).split(/:(.*)/s);
        lastOperationFailed = (await runProvidersAuth(
          templateId as string,
          undefined,
          { addAccount: mode === 'add' },
        )) !== 0;
      }
      continue;
    }
    if (typeof choice === 'string' && choice.startsWith('cloud:')) {
      const id = choice.slice('cloud:'.length);
      if (id === 'opencode') await runOpenCodeCloudDetail();
      continue;
    }
    if (typeof choice === 'string' && choice.startsWith('provider:')) {
      const id = choice.slice('provider:'.length);
      const outcome = await runProviderDetail(id);
      lastOperationFailed = outcome === 'failed';
      if (outcome === 'removed') continue;
    }
  }
}

export async function runProvidersUsage(
  providerId: string | undefined,
  opts: { json?: boolean; saved?: boolean } = {},
): Promise<number> {
  const providerIds = providerId ? [providerId] : undefined;
  const accounts = opts.saved
    ? await readRelayAccountUsage({ providerIds })
    : await getRelayAccountUsage({ providerIds });
  if (opts.json) {
    console.log(JSON.stringify(accounts, null, 2));
  } else if (!accounts.length) {
    p.log.warn(providerId ? `No enabled sign-in account with id "${providerId}".` : 'No signed-in (OAuth) accounts.');
  } else {
    console.log(accounts.map(account => formatAccountUsage(account).join('\n')).join('\n\n'));
  }
  if (providerId && !accounts.length) return 1;
  return accounts.some(account => account.status === 'error') ? 1 : 0;
}

export async function runProvidersCommand(args: string[]): Promise<number> {
  const parsed = parseProvidersArgs(args);
  if (parsed.error) {
    p.log.error(parsed.error);
    return 1;
  }
  if (parsed.showHelp) {
    console.log(providersHelpText());
    return 0;
  }

  if (parsed.subcommand === 'import') return runProvidersImport();
  if (parsed.subcommand === 'list') return runProvidersList();
  if (parsed.subcommand === 'add') return runProvidersAdd(parsed.addTemplateId, { addAccount: parsed.addAccount });
  if (parsed.subcommand === 'remove' && parsed.removeId) return runProvidersRemove(parsed.removeId);
  if (parsed.subcommand === 'rename' && parsed.removeId && parsed.renameName) {
    return runProvidersRename(parsed.removeId, parsed.renameName);
  }
  if (parsed.subcommand === 'refresh-models') return runProvidersRefreshModels(parsed.removeId);
  if (parsed.subcommand === 'usage') return runProvidersUsage(parsed.removeId, { json: parsed.usageJson, saved: parsed.usageSaved });
  if (parsed.subcommand === 'trust-certs') return runProvidersTrustCerts(parsed.trustMode ?? 'status');
  if (parsed.subcommand === 'auth') {
    if (parsed.showHelp || !parsed.removeId) {
      console.log(providerAuthHelpText());
      return 0;
    }
    return runProvidersAuth(parsed.removeId, parsed.authMethod, { addAccount: parsed.addAccount });
  }

  relayIntro('Your AI providers');
  return runProvidersHub();
}

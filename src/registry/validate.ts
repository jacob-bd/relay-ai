// src/registry/validate.ts
import { isDeepStrictEqual } from 'node:util';
import type { RegistryProvider } from './types.js';

/** Only the account and its endpoint matter here. Names and model preferences can change independently. */
export function sameProviderTarget(current: RegistryProvider, expected: RegistryProvider): boolean {
  return current.id === expected.id && current.addedAt === expected.addedAt
    && current.templateId === expected.templateId && current.authRef === expected.authRef
    && current.authType === expected.authType && isDeepStrictEqual(current.api, expected.api);
}

/** Stable provider slug: lowercase alphanumeric + internal hyphens. */
export const PROVIDER_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export function isValidProviderId(id: string): boolean {
  return PROVIDER_ID_PATTERN.test(id);
}

export function slugifyProviderId(displayName: string): string {
  const base = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base) return 'custom-provider';
  if (isValidProviderId(base)) return base;
  const trimmed = base.replace(/^-+|-+$/g, '');
  return isValidProviderId(trimmed) ? trimmed : `custom-${trimmed.slice(0, 40)}`;
}

export function customProviderId(displayName: string): string {
  const slug = slugifyProviderId(displayName);
  return slug.startsWith('custom-') ? slug : `custom-${slug}`;
}

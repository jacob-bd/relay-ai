import type { LanguageModel } from 'ai';

/** Conversation IDs come from clients. Keep the 64 most recent, as in the Codex proxy. */
export class RecentSessions<T> {
  private readonly entries = new Map<string, T>();

  get(key: string): T | undefined {
    const value = this.entries.get(key);
    if (value !== undefined) this.set(key, value);
    return value;
  }

  set(key: string, value: T): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    if (this.entries.size > 64) this.entries.delete(this.entries.keys().next().value!);
  }
}

/** Routes without a conversation ID are bounded by the configured catalog. */
export class ModelCache {
  readonly routes = new Map<string, LanguageModel>();
  readonly sessions = new RecentSessions<LanguageModel>();
}

// In-memory adapter of ServiceSecretStore: tests, and a server started without DATABASE_URL.

import type { ServiceSecretStore } from "../../service-secret-store.ts";

type Entry = { readonly sealed: string; readonly createdAt: Date };

export class InMemoryServiceSecretStore implements ServiceSecretStore {
  readonly #entries = new Map<string, Map<string, Entry>>();

  async get(userId: string, service: string): Promise<string | undefined> {
    return this.#entries.get(userId)?.get(service)?.sealed;
  }

  async put(userId: string, service: string, sealed: string): Promise<void> {
    const entries = this.#entries.get(userId) ?? new Map<string, Entry>();
    entries.set(service, { sealed, createdAt: new Date() });
    this.#entries.set(userId, entries);
  }

  async delete(userId: string, service: string): Promise<boolean> {
    return this.#entries.get(userId)?.delete(service) ?? false;
  }

  async servicesOf(userId: string): Promise<readonly { service: string; createdAt: Date }[]> {
    return [...(this.#entries.get(userId) ?? new Map<string, Entry>())].map(([service, entry]) => ({
      service,
      createdAt: entry.createdAt,
    }));
  }
}

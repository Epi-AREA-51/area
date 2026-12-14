// In-memory adapter of CredentialStore, for tests.

import type { CredentialStore } from "../../outbound/credential-store.ts";

export class InMemoryCredentialStore implements CredentialStore {
  readonly #credentials: ReadonlyMap<string, string>;

  /** Keys are "userId:service". */
  constructor(credentials: Readonly<Record<string, string>> = {}) {
    this.#credentials = new Map(Object.entries(credentials));
  }

  async credentialFor(userId: string, service: string): Promise<string | undefined> {
    return this.#credentials.get(`${userId}:${service}`);
  }
}

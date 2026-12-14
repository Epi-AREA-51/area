// Adapter of the CredentialStore port on the Auth module's public interface.

import type { Auth } from "../../../auth/auth.ts";
import { isServiceId } from "../../../auth/services.ts";
import type { CredentialStore } from "../../outbound/credential-store.ts";

export class AuthCredentialStore implements CredentialStore {
  readonly #auth: Auth;

  constructor(auth: Auth) {
    this.#auth = auth;
  }

  async credentialFor(userId: string, service: string): Promise<string | undefined> {
    return isServiceId(service) ? this.#auth.credentialFor(userId, service) : undefined;
  }
}

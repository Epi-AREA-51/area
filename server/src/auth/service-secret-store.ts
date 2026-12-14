// Where Auth keeps the sealed service credentials that are not OAuth tokens. One per user and
// service. The values are already encrypted (SecretBox): the store never sees them in clear.

export interface ServiceSecretStore {
  get(userId: string, service: string): Promise<string | undefined>;
  /** Replaces the secret the user had for this service. */
  put(userId: string, service: string, sealed: string): Promise<void>;
  /** True when there was one. */
  delete(userId: string, service: string): Promise<boolean>;
  servicesOf(userId: string): Promise<readonly { service: string; createdAt: Date }[]>;
}

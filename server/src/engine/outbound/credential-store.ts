// Outbound port CredentialStore (ADR 0004): the credential a node uses for the owner of the
// workflow, read only while the node runs. Its adapter asks the Auth module; the engine never
// reads the tokens' table.

export interface CredentialStore {
  /** An OAuth access token or a webhook URL; undefined when the user has not connected the service. */
  credentialFor(userId: string, service: string): Promise<string | undefined>;
}

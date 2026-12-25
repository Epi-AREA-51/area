// The form of an OAuth token that Better Auth encrypted (XChaCha20-Poly1305): lowercase hexadecimal,
// 24 bytes of nonce, the ciphertext and 16 bytes of tag, after "$ba$<version>$" when the secret
// has a version (BETTER_AUTH_SECRETS).

const ENCRYPTED = /^(?:\$ba\$(?:0|[1-9]\d*)\$)?(?:[0-9a-f]{2}){40,}$/;

/**
 * Better Auth takes a stored token that does not look encrypted for one saved in clear, and uses it
 * as it is: with one byte changed to a "z", the altered value would go to GitHub or Google instead
 * of being refused. The server never stores a token in clear, so anything else was altered.
 */
export function assertEncryptedToken(stored: string | null | undefined): void {
  if (stored !== null && stored !== undefined && !ENCRYPTED.test(stored)) {
    throw new Error("The stored token is not in its encrypted form");
  }
}

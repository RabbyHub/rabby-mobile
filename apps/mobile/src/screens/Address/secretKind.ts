import { validateAndCleanPrivateKey } from '@/core/apis/privateKey';

/**
 * Returns the normalized private key, or undefined when the secret is not one.
 *
 * `validateAndCleanPrivateKey` strips CR/LF before validating, so a key the
 * clipboard wrapped across lines is still a private key. Detection must ask the
 * validator instead of guessing from separators: a 64-hex key that contains a
 * line break has a separator, but it is not a mnemonic.
 */
export function cleanPrivateKeySecret(raw: string): string | undefined {
  try {
    return validateAndCleanPrivateKey(raw);
  } catch {
    return undefined;
  }
}

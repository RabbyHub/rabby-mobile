// This module runs before RN polyfills load. Keep it independent of the logger,
// Sentry and the wallet services that use both.
export const REDACTED_CREDENTIAL = '[redacted]';

// Exact field names keep token ids, signing flags and keychain_error_signature
// (a bounded failure category) useful. Accept camelCase and HTTP/JSON separators.
const credentialNames = [
  '(?:gas[_-]?account[_-]?)?(?:sig(?:nature)?|session(?:[_-]?(?:id|key|token))?)',
  '(?:(?:access|refresh|auth|id|bearer)[_-]?)?token',
  'auth|(?:proxy[_-]?)?authorization|(?:set[_-]?)?cookie',
  '(?:set[_-]?)?api[_-]?(?:key|sign)',
].join('|');
const credentialField = new RegExp(
  String.raw`(?:^|\.)(?:x[_-])?(?:${credentialNames})$`,
  'i',
);

// Serialized objects can contain escaped quotes, nested values and truncated
// strings. Drop the whole text when it contains a credential assignment.
const credentialAssignment = new RegExp(
  String.raw`(?:^|[^a-z0-9])(?:${credentialNames}|password|private[_-]?key|mnemonic|seed[_-]?phrase|secret)[\\'"]*\s*[:=]`,
  'i',
);
const authValue =
  /\b(?:bearer\s+\S|basic\s+[a-z0-9+/]{8,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)/i;
// A personal_sign result has 65 bytes. Treat longer hex blobs conservatively
// too, since a signature can be embedded in another payload.
const signature = /[a-f0-9]{130}/i;

export function isCredentialKey(key: string) {
  return credentialField.test(key);
}

export function redactCredentialText(text: string) {
  return credentialAssignment.test(text) ||
    authValue.test(text) ||
    signature.test(text)
    ? REDACTED_CREDENTIAL
    : text;
}

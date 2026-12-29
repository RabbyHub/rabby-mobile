import {
  getAndroidKeychainFailureKind,
  getReadRetryReport,
  getReadStorage,
  keychainFlow,
} from './androidKeychainDiagnostics';

describe('Android Keychain bridge diagnostics', () => {
  it.each([
    ['UserNotAuthenticatedException', 'auth_required'],
    ['KeyStoreException: internal Keystore code: -26 message', 'auth_required'],
    ['AEADBadTagException', 'verification_failed'],
    ['KeyStoreException: internal Keystore code: -100 message', 'unsupported'],
    ['KeyStoreException: internal Keystore code: -1000 message', 'unknown'],
    ['KeyPermanentlyInvalidatedException', 'permanently_invalidated'],
    ['InvalidKeyException', 'unknown'],
  ])(
    'classifies legacy %s without overriding typed errors',
    (message, expected) => {
      expect(getAndroidKeychainFailureKind(undefined, message)).toBe(expected);
      expect(
        getAndroidKeychainFailureKind(
          { androidKeychainFailure: 'other' },
          message,
        ),
      ).toBe('other');
      expect(
        getAndroidKeychainFailureKind(
          { androidKeychainFailure: 'transient' },
          message,
        ),
      ).toBe('transient');
    },
  );
  const authStorage = 'KeystoreAESGCM';
  const retry = {
    stage: 'decrypt_first',
    reason: 'auth_required',
    authenticator: 'credential',
    callbackToFailureMs: 10,
  };
  it('keeps skipped expiry distinct from a failed second attempt', () => {
    const report = getReadRetryReport(
      { readRetry: { ...retry, skippedExpired: true } },
      false,
      authStorage,
    );
    expect(report?.tags.keychain_retry_outcome).toBe('expired');
    expect(report?.tags).not.toHaveProperty('keychain_retry_failure');
  });
  it.each([
    { stage: 'secret' },
    { reason: 'secret' },
    { authenticator: 'secret' },
    { callbackToFailureMs: -1 },
    { callbackToFailureMs: 60_001 },
    { callbackToFailureMs: 0.1 },
    { retryFailure: 'auth_required' },
    { skippedExpired: true },
    { skippedExpired: 'false' },
    { authenticator: 'none' },
  ])('ignores malformed recovery fields %p', fields => {
    expect(
      getReadRetryReport(
        { androidReadRecovered: true, readRetry: { ...retry, ...fields } },
        true,
        authStorage,
      ),
    ).toBeUndefined();
  });
  it('ignores unconfirmed, impossible or unreadable retry metadata', () => {
    expect(
      getReadRetryReport({ readRetry: retry }, true, authStorage),
    ).toBeUndefined();
    expect(
      getReadRetryReport({ readRetry: retry }, false, authStorage),
    ).toBeUndefined();
    expect(
      getReadRetryReport(
        {
          androidReadRecovered: true,
          get readRetry() {
            throw new Error('bridge unavailable');
          },
        },
        true,
        authStorage,
      ),
    ).toBeUndefined();
    expect(
      getReadRetryReport(
        {
          androidReadRecovered: true,
          keyLocation: 'tee',
          readRetry: { ...retry, reason: 'unsupported' },
        },
        true,
        authStorage,
      ),
    ).toBeUndefined();
    expect(
      getReadRetryReport(
        {
          androidReadRecovered: true,
          keyLocation: 'strongbox',
          readRetry: retry,
        },
        true,
        'KeystoreAESGCM_NoAuth',
      ),
    ).toBeUndefined();
    expect(getReadStorage({ keychainStorage: 'unexpected' })).toBeUndefined();
    expect(keychainFlow('unexpected' as never)).toBe('other');
  });
});

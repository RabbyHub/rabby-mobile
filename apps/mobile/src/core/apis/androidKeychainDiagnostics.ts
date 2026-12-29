// The native bridge may include credentials, aliases and provider messages.
// Return only bounded fields, never spread a native result or rejection.
const failureKinds = [
  'auth_required',
  'permanently_invalidated',
  'verification_failed',
  'unsupported',
  'transient',
  'other',
] as const;
type FailureKind = (typeof failureKinds)[number];
function isFailureKind(value: unknown): value is FailureKind {
  return (
    typeof value === 'string' && failureKinds.includes(value as FailureKind)
  );
}

export type KeychainDiagnosticFlow =
  | 'set_password_guide'
  | 'biometrics_setup'
  | 'unlock';

export function keychainFlow(flow?: KeychainDiagnosticFlow) {
  return flow === 'set_password_guide' ||
    flow === 'biometrics_setup' ||
    flow === 'unlock'
    ? flow
    : 'other';
}

export function getReadStorage(info: unknown) {
  const storage = (info as { keychainStorage?: unknown } | null)
    ?.keychainStorage;
  switch (storage) {
    case 'KeystoreAESGCM':
    case 'KeystoreAESGCM_NoAuth':
    case 'KeystoreRSAECB':
    case 'KeystoreAESCBC':
      return storage;
    default:
      return undefined;
  }
}

export function getAndroidKeychainFailureKind(
  info: unknown,
  message: string,
): FailureKind | 'unknown' {
  const native = (info as { androidKeychainFailure?: unknown } | null)
    ?.androidKeychainFailure;
  if (isFailureKind(native)) return native;

  // Old native builds only carried a wrapped message. Never confuse -1000
  // with -100 or treat an authorization refusal as a revoked key.
  if (/KeyPermanentlyInvalidated|permanently invalidated/i.test(message))
    return 'permanently_invalidated';
  if (
    /UserNotAuthenticated|user not authenticated|KEY_USER_NOT_AUTHENTICATED|internal Keystore code: -26\b/i.test(
      message,
    )
  )
    return 'auth_required';
  if (
    /VERIFICATION_FAILED|Signature\/MAC verification failed|AEADBadTagException|internal Keystore code: -30\b/i.test(
      message,
    )
  )
    return 'verification_failed';
  if (
    /internal Keystore code: -100\b|Error::Km\(r#UNIMPLEMENTED\)/i.test(message)
  )
    return 'unsupported';
  return 'unknown';
}

export function getReadRetryReport(
  info: unknown,
  recovered: boolean,
  storage?: string,
) {
  try {
    const result = info as Record<string, unknown> | null;
    const retry = result?.readRetry;
    if (!retry || typeof retry !== 'object') return;
    if (recovered && result?.androidReadRecovered !== true) return;
    const {
      reason,
      stage,
      authenticator,
      callbackToFailureMs,
      skippedExpired,
      retryFailure,
    } = retry as Record<string, unknown>;
    const noAuth = storage === 'KeystoreAESGCM_NoAuth';
    if (
      (!noAuth && storage !== 'KeystoreAESGCM') ||
      (stage !== 'decrypt_first' && stage !== 'decrypt_second') ||
      (reason !== 'verification_failed' &&
        reason !== 'unsupported' &&
        reason !== 'auth_required') ||
      (reason !== 'auth_required' && result?.keyLocation !== 'strongbox')
    )
      return;
    if (noAuth) {
      if (
        authenticator !== 'none' ||
        callbackToFailureMs !== undefined ||
        reason === 'auth_required'
      )
        return;
    } else if (
      (authenticator !== 'biometric' &&
        authenticator !== 'credential' &&
        authenticator !== 'unknown') ||
      typeof callbackToFailureMs !== 'number' ||
      !Number.isInteger(callbackToFailureMs) ||
      callbackToFailureMs < 0 ||
      callbackToFailureMs > 60_000
    )
      return;
    if (
      (skippedExpired !== undefined && typeof skippedExpired !== 'boolean') ||
      (skippedExpired === true && (noAuth || retryFailure !== undefined)) ||
      (recovered && (skippedExpired || retryFailure !== undefined)) ||
      (!recovered && !skippedExpired && !isFailureKind(retryFailure))
    )
      return;
    const outcome = recovered
      ? 'recovered'
      : skippedExpired
      ? 'expired'
      : 'failed';
    return {
      tags: {
        keychain_retry_stage: stage,
        keychain_retry_reason: reason,
        keychain_retry_authenticator: authenticator,
        keychain_retry_outcome: outcome,
        ...(retryFailure
          ? { keychain_retry_failure: retryFailure as string }
          : null),
      },
      extra: noAuth ? {} : { readRetry: { callbackToFailureMs } },
    };
  } catch {
    // Malformed optional diagnostics cannot break a valid read.
    return;
  }
}

export type AndroidReadStatus = {
  flow?: KeychainDiagnosticFlow;
  outcome:
    | 'request_failed'
    | 'native_failed'
    | 'entry_unavailable'
    | 'cancelled'
    | 'prompt_incomplete'
    | 'payload_failed'
    | 'action_failed'
    | 'verification_failed'
    | 'success';
  recovery?: ReturnType<typeof getReadRetryReport>;
  location?: string;
  storage?: string;
};

export function reportAndroidReadOutcome(
  read: AndroidReadStatus,
  source: string,
  verifyRecoveredWrite: boolean,
) {
  if (!verifyRecoveredWrite && !read.recovery) return;
  // A recovered native read can still be followed by a cancelled prompt or
  // rejected wallet verification. Report its final request result separately.
  const scene = verifyRecoveredWrite
    ? 'android-keychain-recovered-write-verification'
    : 'android-keychain-read-recovered';
  const tags = {
    scene,
    keychain_operation: 'read',
    keychain_source: source,
    keychain_flow: keychainFlow(read.flow),
    keychain_request_result: read.outcome,
    ...(read.location ? { keychain_key_location: read.location } : null),
    ...(read.storage ? { keychain_storage: read.storage } : null),
    ...read.recovery?.tags,
  };
  const extra = read.recovery?.extra;
  void import('@sentry/react-native')
    .then(sentry =>
      sentry.captureMessage(scene, {
        level: 'info',
        // The SDK deduplicates adjacent messages without comparing tags.
        fingerprint: [
          scene,
          tags.keychain_flow,
          tags.keychain_request_result,
          read.recovery?.tags.keychain_retry_reason ?? 'none',
          read.recovery?.tags.keychain_retry_stage ?? 'none',
          read.recovery?.tags.keychain_retry_authenticator ?? 'none',
        ],
        tags,
        extra,
      }),
    )
    .catch(() => undefined);
}

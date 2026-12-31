import { Platform } from 'react-native';
import { RABBY_MOBILE_KR_PWD } from '@/constant/encryptor';
import { BroadcastEvent } from '@/constant/event';
import {
  bindKeyringEvent,
  bindKeyringEventAfterRegistration,
  bindKeyringEventSync,
  getKeyringMemStoreStateSnapshot,
  hasKeyringPublicAccountSnapshot,
  isKeyringBootedSnapshot,
  isKeyringRuntimeReadySnapshot,
  isKeyringUnlockedSnapshot,
  keyringServiceApi,
  refreshKeyringMemStoreKeyringsIfPossible,
  submitKeyringPasswordForUnlock,
} from '@/core/serviceApi/keyring';
import { broadcastSessionEventSync } from '@/core/serviceApi/session';
import {
  getPreferenceSnapshot,
  initCurrentAccountSync,
  setPreferenceSync,
} from '@/core/serviceApi/preference';
import { perpsServiceApi } from '@/core/serviceApi/perps';
import { makeEEClass } from './event';
import { formatTimeReadable } from '@/utils/time';
import {
  resetMultipleFailed,
  checkMultipleFailed,
  shouldRejectUnlockDueToMultipleFailed,
} from '../utils/unlockRateLimit';
import { perfEvents } from '../utils/perf';
import {
  getPersistedUnlockSessionExpireTime,
  refreshAutolockTimeout,
} from './autoLock';
import { logger } from '@/utils/logger';
import { traceAndroidInstant } from '../utils/androidTrace';
import { isNonProductionDiagnosticsEnabled } from '../utils/diagnosticEnv';
import { runAfterHomePostStartupReady } from '../utils/homeStartupReady';
import { recordKeyringRuntimeConvergenceDiagnostic } from '../utils/startupDiagnostics';
import type {
  KeyringAuthTransition,
  KeyringPasswordOrigin,
} from '@rabby-wallet/service-keyring';

export type WalletPasswordUpdateOptions = {
  passwordOrigin?: KeyringPasswordOrigin;
  pendingAuthTransition?: KeyringAuthTransition;
};

function getKeyringPasswordUpdateOptions(
  options: WalletPasswordUpdateOptions = {},
) {
  return {
    passwordState: {
      version: 1 as const,
      origin: options.passwordOrigin || ('user' as const),
      pendingAuthTransition: options.pendingAuthTransition,
    },
  };
}

export const enum PasswordStatus {
  Unknown = -1,
  UseBuiltIn = 1,
  Custom = 11,
}

export type UIAuthType = 'none' | 'password' | 'biometrics';
export type UnlockWalletOptions = {
  trustedPassword?: boolean;
  trustedVaultKeyString?: string;
  onTrustedVaultKeyString?: (vaultKeyString: string) => void | Promise<void>;
  deferMemStoreKeyringsUpdate?: boolean;
  deferKeyringRuntimeRestore?: boolean;
};
export type ValidationBehaviorOnFinishedContext = {
  hasSetupCustomPassword?: boolean;
  authType?: UIAuthType;
  getValidatedPassword: () => string;
};
export type ValidationBehaviorProps = {
  /**
   * @description external-defined validatie password user input.
   * Throw an error to interrupt the post process, and `error.message` will be shown.
   *
   * @param password
   */
  validationHandler?(password: string): void | Promise<void>;
  onFinished?(ctx: ValidationBehaviorOnFinishedContext): void;
};

const DefaultValidationPassword: ValidationBehaviorProps['validationHandler'] &
  object = verifyPasswordOrUnlock;
const noop = () => {};

export function parseValidationBehavior(props?: ValidationBehaviorProps) {
  const { validationHandler, onFinished } = props || {};
  return {
    validationHandler: validationHandler || DefaultValidationPassword,
    onFinished: onFinished || noop.bind(null),
  };
}

function getInitError(password: string) {
  if (password === RABBY_MOBILE_KR_PWD) {
    return {
      error: 'Incorret Password',
    };
  }

  return { error: '' };
}

/* ===================== Password:start ===================== */
async function safeVerifyPassword(password: string) {
  const result = { success: false, error: null as null | Error };
  try {
    await keyringServiceApi.verifyPassword(password);
    result.success = true;
  } catch (error: any) {
    result.success = false;
    result.error = error?.message;
  }

  return result;
}

const ERRORS = {
  INCORRECT_PASSWORD: 'Incorrect password',
  CURRENT_IS_INCORRET: 'Current password is incorrect',
};

const isAndroid = Platform.OS === 'android';
const KEYRING_RUNTIME_CONVERGENCE_FALLBACK_MS = 5000;

function traceAndroidUnlockPerf(
  event: string,
  data: Record<string, unknown> = {},
) {
  if (!isAndroid || !isNonProductionDiagnosticsEnabled) {
    return;
  }

  logger.info(`[RabbyUnlockPerf:lock] ${event}`, data);
  console.info('[RabbyUnlockPerf:lock]', event, data);
  traceAndroidInstant(`unlock.lock_api.${event}`, data);
}

function getKeyringRuntimeDiagnosticState() {
  const state = getKeyringMemStoreStateSnapshot();

  return {
    runtimeReady: state?.keyringRuntimeReady,
    runtimeRestoring: state?.keyringRuntimeRestoring,
    runtimeError: state?.keyringRuntimeRestoreError,
    keyringCount: state?.keyrings.length || 0,
  };
}

function traceKeyringRuntimeConvergence(
  event: string,
  data: Record<string, unknown> = {},
) {
  const payload = {
    ...getKeyringRuntimeDiagnosticState(),
    ...data,
  };

  recordKeyringRuntimeConvergenceDiagnostic(event, payload);
  traceAndroidUnlockPerf(event, payload);
}

export async function throwErrorIfInvalidPwd(password: string) {
  try {
    await keyringServiceApi.verifyPassword(password);
  } catch (error) {
    throw new Error(ERRORS.INCORRECT_PASSWORD);
  }
}

export async function verifyPasswordOrUnlock(password: string) {
  if (isKeyringUnlockedSnapshot()) {
    await throwErrorIfInvalidPwd(password);
    updateUnlockTime();
    return;
  }

  const result = await unlockWallet(password);
  if (result.error) {
    throw new Error(result.formFieldError || ERRORS.INCORRECT_PASSWORD);
  }
  updateUnlockTime();
  notifyPostUnlockUIReady();
}

// Only called after the new password has been committed. A cleanup error
// cannot roll it back and must not leave Keychain using the old password.
async function finishPasswordChange(): Promise<{
  error: string;
  perpsResetFailed?: true;
}> {
  try {
    await perpsServiceApi.resetStore();
    return { error: '' };
  } catch {
    logger.warn('[lock] Perps reset failed after password change');
    return { error: '', perpsResetFailed: true };
  }
}

export async function setupWalletPassword(
  newPassword: string,
  options: WalletPasswordUpdateOptions = {},
) {
  const result = getInitError(newPassword);
  if (result.error) return result;

  if (!newPassword) {
    result.error = 'Password cannot be empty';
    return result;
  }

  try {
    const r = await safeVerifyPassword(RABBY_MOBILE_KR_PWD);
    if (r.error) {
      throw new Error(ERRORS.CURRENT_IS_INCORRET);
    }
    await keyringServiceApi.updatePassword(
      RABBY_MOBILE_KR_PWD,
      newPassword,
      getKeyringPasswordUpdateOptions(options),
    );
    return finishPasswordChange();
  } catch (error: any) {
    result.error = error?.message || 'Failed to set password';
  }

  return result;
}

export async function updateWalletPassword(
  oldPassword: string,
  newPassword: string,
  options: WalletPasswordUpdateOptions = {},
) {
  const result = getInitError(newPassword);
  if (result.error) return result;

  try {
    const r = await safeVerifyPassword(oldPassword);
    if (r.error) throw new Error(ERRORS.CURRENT_IS_INCORRET);
  } catch (error) {
    result.error = ERRORS.CURRENT_IS_INCORRET;
    return result;
  }

  try {
    await keyringServiceApi.updatePassword(
      oldPassword,
      newPassword,
      getKeyringPasswordUpdateOptions(options),
    );
    return finishPasswordChange();
  } catch (error) {
    result.error = 'Failed to set password';
  }

  return result;
}

export async function shouldAskSetPassword() {
  const lockInfo = await getRabbyLockInfo();

  if (!lockInfo.isUseCustomPwd) return true;

  return (await keyringServiceApi.getCountOfAccountsInKeyring()) === 0;
}

export async function resetPasswordOnUI(
  newPassword: string,
  options: WalletPasswordUpdateOptions = {},
) {
  const result = getInitError(newPassword);
  if (result.error) return result;

  try {
    const hasAccountsInKeyring =
      (await keyringServiceApi.getCountOfAccountsInKeyring()) > 0;

    if (hasAccountsInKeyring) {
      const lockInfo = await getRabbyLockInfo();
      if (!lockInfo.isUseCustomPwd) {
        const setup = await setupWalletPassword(newPassword, options);
        if (!setup.error) return setup;
        result.error = 'Failed to reset password';
      } else {
        throw new Error(
          'Cannot reset password when using custom password and have rest accounts',
        );
      }
    } else {
      await keyringServiceApi.resetPassword(
        newPassword,
        getKeyringPasswordUpdateOptions(options),
      );
      return finishPasswordChange();
    }
  } catch (error) {
    console.error(error);
    result.error = 'Failed to reset password';
  }

  return result;
}

export async function dangerouslyResetPasswordAndKeyrings(
  oldPassword: string,
  newPassword?: string,
) {
  const result = { error: '' };
  if (result.error) return result;

  try {
    await keyringServiceApi.dangerouslyResetPasswordAndKeyrings(
      oldPassword,
      newPassword,
    );
    await perpsServiceApi.resetStore();
  } catch (error) {
    console.error(error);
    result.error = 'Failed to reset password an clear keyrings';
  }

  return result;
}

/**
 * @warn ONLY used in test package, not used in production
 */
export async function clearCustomPassword(currentPassword: string) {
  const result = getInitError(currentPassword);
  if (result.error) return result;
  try {
    const r = await safeVerifyPassword(currentPassword);
    if (r.error) throw new Error(ERRORS.CURRENT_IS_INCORRET);
  } catch (error) {
    result.error = ERRORS.CURRENT_IS_INCORRET;
    return result;
  }

  try {
    await keyringServiceApi.updatePassword(
      currentPassword,
      RABBY_MOBILE_KR_PWD,
      getKeyringPasswordUpdateOptions({ passwordOrigin: 'built-in' }),
    );
    await perpsServiceApi.resetStore();
  } catch (error) {
    result.error = 'Failed to cancel password';
  }

  return result;
}

/* ===================== Password:end ===================== */

export async function getRabbyLockInfo() {
  const info = {
    pwdStatus: PasswordStatus.Unknown,
    isUseBuiltInPwd: false,
    isUseCustomPwd: false,
    isUseBiometrics: false,
  };

  try {
    const verifyResult = await safeVerifyPassword(RABBY_MOBILE_KR_PWD);
    info.pwdStatus = verifyResult.success
      ? PasswordStatus.UseBuiltIn
      : PasswordStatus.Custom;
  } catch (e) {
    info.pwdStatus = PasswordStatus.Unknown;
  }

  info.isUseBuiltInPwd = info.pwdStatus === PasswordStatus.UseBuiltIn;
  info.isUseCustomPwd = info.pwdStatus === PasswordStatus.Custom;

  return info;
}

async function tryAutoUnlockRabbyMobile() {
  if (!isKeyringBootedSnapshot()) {
    await keyringServiceApi.boot(
      RABBY_MOBILE_KR_PWD,
      getKeyringPasswordUpdateOptions({ passwordOrigin: 'built-in' }),
    );
  }
  const lockInfo = await getRabbyLockInfo();

  try {
    if (lockInfo.isUseBuiltInPwd && !isKeyringUnlockedSnapshot()) {
      await keyringServiceApi.submitPassword(RABBY_MOBILE_KR_PWD);
    } else if (!isKeyringUnlockedSnapshot()) {
      await keyringServiceApi.restoreUnencryptedKeyrings();
    }
  } catch (e) {
    console.error('[tryAutoUnlockRabbyMobile]');
    console.error(e);
  }

  return {
    lockInfo,
  };
}

export function isUnlocked() {
  return isKeyringUnlockedSnapshot();
}

export function isKeyringRuntimeReady() {
  return isKeyringRuntimeReadySnapshot();
}

export async function ensureKeyringRuntimeReady(reason = 'lock_api') {
  return keyringServiceApi.ensureKeyringRuntimeReady(reason);
}

const keyringRuntimeConvergenceRef = {
  generation: 0,
  cancel: null as (() => void) | null,
  running: false,
};

function cancelKeyringRuntimeConvergence(reason: string) {
  keyringRuntimeConvergenceRef.generation += 1;
  const cancel = keyringRuntimeConvergenceRef.cancel;
  keyringRuntimeConvergenceRef.cancel = null;
  cancel?.();
  keyringRuntimeConvergenceRef.cancel = null;
  traceKeyringRuntimeConvergence('keyring_runtime_convergence_cancel', {
    reason,
  });
}

export function scheduleKeyringRuntimeConvergence(reason = 'unknown') {
  if (!isKeyringUnlockedSnapshot()) {
    traceKeyringRuntimeConvergence('keyring_runtime_convergence_skip_locked', {
      reason,
    });
    return () => undefined;
  }

  keyringRuntimeConvergenceRef.cancel?.();
  const generation = keyringRuntimeConvergenceRef.generation + 1;
  keyringRuntimeConvergenceRef.generation = generation;

  traceKeyringRuntimeConvergence('keyring_runtime_convergence_scheduled', {
    reason,
    generation,
    fallbackMs: KEYRING_RUNTIME_CONVERGENCE_FALLBACK_MS,
    runtimeReady: isKeyringRuntimeReadySnapshot(),
  });

  const cancelHomeReadyWait = runAfterHomePostStartupReady(
    () => {
      if (generation !== keyringRuntimeConvergenceRef.generation) {
        traceKeyringRuntimeConvergence(
          'keyring_runtime_convergence_skip_stale',
          {
            reason,
            generation,
          },
        );
        return;
      }

      keyringRuntimeConvergenceRef.cancel = null;
      if (!isKeyringUnlockedSnapshot()) {
        traceKeyringRuntimeConvergence(
          'keyring_runtime_convergence_skip_locked_run',
          {
            reason,
            generation,
          },
        );
        return;
      }

      if (keyringRuntimeConvergenceRef.running) {
        traceKeyringRuntimeConvergence(
          'keyring_runtime_convergence_skip_running',
          {
            reason,
            generation,
          },
        );
        return;
      }

      keyringRuntimeConvergenceRef.running = true;
      const startedAt = Date.now();
      traceKeyringRuntimeConvergence('keyring_runtime_convergence_start', {
        reason,
        generation,
        runtimeReady: isKeyringRuntimeReadySnapshot(),
      });

      void Promise.resolve()
        .then(() => refreshKeyringMemStoreKeyringsIfPossible())
        .then(() => {
          traceKeyringRuntimeConvergence('keyring_runtime_convergence_end', {
            reason,
            generation,
            elapsedMs: Date.now() - startedAt,
            runtimeReady: isKeyringRuntimeReadySnapshot(),
          });
        })
        .catch(error => {
          traceKeyringRuntimeConvergence('keyring_runtime_convergence_error', {
            reason,
            generation,
            elapsedMs: Date.now() - startedAt,
            error: error instanceof Error ? error.message : String(error),
          });
        })
        .finally(() => {
          keyringRuntimeConvergenceRef.running = false;
        });
    },
    {
      fallbackMs: KEYRING_RUNTIME_CONVERGENCE_FALLBACK_MS,
      label: 'keyring_runtime_convergence',
    },
  );

  const cancel = () => {
    if (generation !== keyringRuntimeConvergenceRef.generation) {
      return;
    }

    keyringRuntimeConvergenceRef.generation += 1;
    keyringRuntimeConvergenceRef.cancel = null;
    cancelHomeReadyWait();
    traceKeyringRuntimeConvergence('keyring_runtime_convergence_cancel', {
      reason: 'dispose',
    });
  };

  keyringRuntimeConvergenceRef.cancel = cancel;
  return cancel;
}

export async function isLockedWithCustomPassword() {
  if (isKeyringUnlockedSnapshot()) return false;

  const lockInfo = await getRabbyLockInfo();
  return lockInfo.isUseCustomPwd;
}

export type UnlockResultErrors = {
  error: string;
  formFieldError?: string;
  toastError?: string;
};
async function unlockWallet(
  password: string,
  options: UnlockWalletOptions = {},
) {
  const unlockResult = {
    error: '',
    formFieldError: '',
    toastError: '',
  } as UnlockResultErrors;
  const startedAt = Date.now();

  traceAndroidUnlockPerf('unlock_wallet_start');

  const checkReject = shouldRejectUnlockDueToMultipleFailed();
  if (checkReject.reject) {
    unlockResult.error = ERRORS.INCORRECT_PASSWORD;
    unlockResult.formFieldError = 'Too many failed attempts';
    unlockResult.toastError = `Too many failed attempts, please try again after ${formatTimeReadable(
      Math.floor(checkReject.timeDiff / 1e3),
    )}`;
    return unlockResult;
  }

  try {
    traceAndroidUnlockPerf('submit_password_start', {
      elapsedMs: Date.now() - startedAt,
    });
    await submitKeyringPasswordForUnlock(password, {
      trustedPassword: options.trustedPassword,
      trustedVaultKeyString: options.trustedVaultKeyString,
      onTrustedVaultKeyString: options.onTrustedVaultKeyString,
      deferMemStoreKeyringsUpdate: options.deferMemStoreKeyringsUpdate,
      deferKeyringRuntimeRestore: options.deferKeyringRuntimeRestore,
    });
    traceAndroidUnlockPerf('submit_password_end', {
      elapsedMs: Date.now() - startedAt,
    });
    resetMultipleFailed();
  } catch (err) {
    traceAndroidUnlockPerf('submit_password_error', {
      elapsedMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    });
    unlockResult.error = ERRORS.INCORRECT_PASSWORD;
    checkMultipleFailed();
    return unlockResult;
  }

  traceAndroidUnlockPerf('post_submit_start', {
    elapsedMs: Date.now() - startedAt,
  });
  initCurrentAccountSync();
  broadcastSessionEventSync(BroadcastEvent.unlock);
  traceAndroidUnlockPerf('unlock_wallet_end', {
    elapsedMs: Date.now() - startedAt,
  });

  return unlockResult;
}

export async function lockWallet() {
  await keyringServiceApi.setLocked();
  clearUnlockTime();
  broadcastSessionEventSync(BroadcastEvent.accountsChanged, []);
  broadcastSessionEventSync(BroadcastEvent.lock);
}

const { EventEmitter: UnlockTimeEvent } = makeEEClass<{
  updated: (time: number) => void;
}>();
export const unlockTimeEvent = new UnlockTimeEvent();

const { EventEmitter: AppLaunchLockEvent } = makeEEClass<{
  changed: (enabled: boolean) => void;
}>();
export const appLaunchLockEvent = new AppLaunchLockEvent();

function normalizeUnlockTime(time: unknown) {
  return typeof time === 'number' && Number.isFinite(time) && time > 0
    ? time
    : 0;
}

function readPersistedUnlockTime() {
  const preference = getPreferenceSnapshot();
  if (!preference) {
    return null;
  }

  return normalizeUnlockTime(preference.lastUnlockTime);
}

const unlockTimeRef = {
  current: readPersistedUnlockTime() ?? 0,
};

function syncUnlockTimeFromPreference() {
  const persistedUnlockTime = readPersistedUnlockTime();
  if (
    persistedUnlockTime !== null &&
    (unlockTimeRef.current === 0 || persistedUnlockTime > unlockTimeRef.current)
  ) {
    unlockTimeRef.current = persistedUnlockTime;
  }

  return unlockTimeRef.current;
}

export function getUnlockTime() {
  return syncUnlockTimeFromPreference();
}

export async function updateUnlockTime() {
  const time = Date.now();
  unlockTimeRef.current = time;
  setPreferenceSync({
    lastUnlockTime: time,
  });
  refreshAutolockTimeout();
  unlockTimeEvent.emit('updated', time);
}

export function clearUnlockTime() {
  unlockTimeRef.current = 0;
  setPreferenceSync({
    lastUnlockTime: 0,
    unlockSessionExpireTime: 0,
  });
  unlockTimeEvent.emit('updated', 0);
}

export function isAppLaunchLockEnabled() {
  return getPreferenceSnapshot('appLaunchLock') ?? false;
}

export function setAppLaunchLockEnabled(enabled: boolean) {
  setPreferenceSync({ appLaunchLock: enabled });
  appLaunchLockEvent.emit('changed', enabled);
}

export function isUnlockSessionValid(now = Date.now()) {
  // App Launch Lock only disables post-unlock session reuse, which is
  // equivalent to treating any saved session as already expired. Full keyring
  // unlock paths are unaffected.
  if (isAppLaunchLockEnabled()) return false;

  const unlockTime = getUnlockTime();
  if (!unlockTime) return false;
  if (unlockTime > now) return false;

  const expireTime = getPersistedUnlockSessionExpireTime();
  if (expireTime !== -1 && expireTime <= now) return false;

  if (!isKeyringUnlockedSnapshot() && !hasKeyringPublicAccountSnapshot()) {
    return false;
  }

  return true;
}

function makeLockApiWithUpdateUnlockTime<T extends (...args: any[]) => any>(
  fn: T,
  shouldUpdateUnlockTime: (
    result: Awaited<ReturnType<T>>,
  ) => boolean | Promise<boolean> = () => true,
): T {
  return async function (...args) {
    const res = await fn(...args);
    if (await shouldUpdateUnlockTime(res)) {
      updateUnlockTime();
    }
    return res;
  } as T;
}

export const tryAutoUnlockRabbyMobileWithUpdateUnlockTime = async () => {
  const wasUnlocked = isKeyringUnlockedSnapshot();
  const result = await tryAutoUnlockRabbyMobile();
  if (isKeyringUnlockedSnapshot()) {
    updateUnlockTime();
    if (!wasUnlocked) {
      notifyPostUnlockUIReady();
    }
  }
  return result;
};

/**
 * Unlocks the built-in password for an accountless wallet when the user starts
 * an onboarding action. This intentionally skips the post-unlock UI event so
 * it cannot reset the GetStarted navigation stack while the action is starting.
 */
export async function ensureAccountlessWalletUnlocked(
  options: {
    pwdStatus?: PasswordStatus;
  } = {},
): Promise<{
  unlocked: boolean;
  pwdStatus?: PasswordStatus;
}> {
  if (isKeyringUnlockedSnapshot()) {
    return { unlocked: true };
  }

  try {
    // An empty wallet has no vault or keyring to decrypt. On a fresh wallet,
    // or one already verified as built-in, one boot is enough to hydrate the
    // unlocked runtime. The generic path's extra lock-info and submitPassword
    // verification passes would add two more 600k PBKDF2 rounds for no gain.
    const isBooted = isKeyringBootedSnapshot();
    const hasVault = await keyringServiceApi.hasVault();
    const canUseBuiltInBoot =
      !hasVault &&
      (isBooted
        ? options.pwdStatus === PasswordStatus.UseBuiltIn
        : options.pwdStatus !== PasswordStatus.Custom);
    if (canUseBuiltInBoot) {
      await keyringServiceApi.boot(
        RABBY_MOBILE_KR_PWD,
        getKeyringPasswordUpdateOptions({ passwordOrigin: 'built-in' }),
      );
      const unlocked = isKeyringUnlockedSnapshot();
      if (unlocked) {
        updateUnlockTime();
      }
      return {
        unlocked,
        pwdStatus: PasswordStatus.UseBuiltIn,
      };
    }

    const { lockInfo } = await tryAutoUnlockRabbyMobile();
    if (!isKeyringUnlockedSnapshot()) {
      return { unlocked: false, pwdStatus: lockInfo.pwdStatus };
    }
    updateUnlockTime();
    return { unlocked: true, pwdStatus: lockInfo.pwdStatus };
  } catch (error) {
    console.error('[ensureAccountlessWalletUnlocked]', error);
    return { unlocked: false };
  }
}

export const unlockWalletWithUpdateUnlockTime = makeLockApiWithUpdateUnlockTime(
  unlockWallet,
  result => !result.error,
);
export const safeVerifyPasswordAndUpdateUnlockTime =
  makeLockApiWithUpdateUnlockTime(safeVerifyPassword, result => result.success);

export function subscribeAppLock(fn: () => any) {
  return bindKeyringEventSync('lock', fn);
}

type WalletAuthUnlockedContext = {
  isFirstTimeAfterLaunch: boolean;
};

const pendingPostUnlockUIReadyRef = {
  current: null as WalletAuthUnlockedContext | null,
};

export function notifyPostUnlockUIReady(
  expectedCtx?: WalletAuthUnlockedContext,
) {
  const ctx = pendingPostUnlockUIReadyRef.current;
  if (!ctx || (expectedCtx && ctx !== expectedCtx)) {
    return;
  }

  pendingPostUnlockUIReadyRef.current = null;
  if (!isKeyringUnlockedSnapshot()) {
    return;
  }

  traceAndroidUnlockPerf('post_unlock_ui_ready_emit_start', {
    listenerCount: perfEvents.listenerCount('POST_UNLOCK_UI_READY'),
    legacyListenerCount: perfEvents.listenerCount(
      'USER_MANUALLY_UNLOCK_UI_READY',
    ),
  });
  perfEvents.emit('POST_UNLOCK_UI_READY', ctx);
  perfEvents.emit('USER_MANUALLY_UNLOCK_UI_READY', ctx);
  traceAndroidUnlockPerf('post_unlock_ui_ready_emit_end');
}

export function deferNotifyPostUnlockUIReady() {
  const ctx = pendingPostUnlockUIReadyRef.current;
  if (!ctx) {
    return null;
  }
  // Capture this unlock so delayed callbacks cannot consume a later unlock.
  return () => notifyPostUnlockUIReady(ctx);
}

/** @deprecated use notifyPostUnlockUIReady */
export function notifyUserManuallyUnlockUIReady(
  expectedCtx?: WalletAuthUnlockedContext,
) {
  notifyPostUnlockUIReady(expectedCtx);
}

/** @deprecated use deferNotifyPostUnlockUIReady */
export function deferNotifyUserManuallyUnlockUIReady() {
  return deferNotifyPostUnlockUIReady();
}

let lockUnlockEventBridgeStarted = false;

export function startLockUnlockEventBridge() {
  if (lockUnlockEventBridgeStarted) {
    return;
  }

  lockUnlockEventBridgeStarted = true;
  const isFirstTimeAfterLaunchRef = {
    current: true,
  };
  bindKeyringEventAfterRegistration('unlock', ctx => {
    console.debug('[perf] keyringService unlock event ctx', ctx);
    if ((ctx as { scene?: string }).scene === 'unlock') {
      const isFirstTimeAfterLaunch = isFirstTimeAfterLaunchRef.current;
      isFirstTimeAfterLaunchRef.current = false;
      pendingPostUnlockUIReadyRef.current = {
        isFirstTimeAfterLaunch,
      };
      traceAndroidUnlockPerf('wallet_auth_unlocked_emit_start', {
        isFirstTimeAfterLaunch,
        listenerCount: perfEvents.listenerCount('WALLET_AUTH_UNLOCKED'),
        legacyListenerCount: perfEvents.listenerCount('USER_MANUALLY_UNLOCK'),
      });
      perfEvents.emit('WALLET_AUTH_UNLOCKED', {
        isFirstTimeAfterLaunch,
      });
      perfEvents.emit('USER_MANUALLY_UNLOCK', {
        isFirstTimeAfterLaunch,
      });
      traceAndroidUnlockPerf('wallet_auth_unlocked_emit_end');
      scheduleKeyringRuntimeConvergence('wallet_auth_unlocked');
    }
  });
  bindKeyringEventAfterRegistration('lock', () => {
    pendingPostUnlockUIReadyRef.current = null;
    cancelKeyringRuntimeConvergence('lock');
  });
}

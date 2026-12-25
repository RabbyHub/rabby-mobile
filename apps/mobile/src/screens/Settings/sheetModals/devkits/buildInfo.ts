import dayjs from 'dayjs';
import * as apisKeychain from '@/core/apis/keychain';
import { IS_ANDROID } from '@/core/native/utils';
import {
  APP_RUNTIME_ENV,
  BUILD_CHANNEL,
  BUILD_GIT_INFO,
  IS_CONSOLE_STRIPPED,
  IS_HERMES_ENABLED,
} from '@/constant/env';
import { isNonPublicProductionEnv } from '@/constant';
import { isOnlineWorkerThreadEnabled } from '@/core/config/online';
import { isWorkerThreadRunning } from '@/perfs/thread';
import {
  describeSetPasswordGuideRollout,
  getIsInSetPasswordGuideRollout,
  joinSetPasswordGuideRollout,
} from '@/screens/Home/utils/setPasswordGuideRolloutState';

function getBuildInfoErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return String(error);
}

function formatBuildInfoBoolean(value: boolean | null | undefined) {
  if (typeof value !== 'boolean') {
    return 'unknown';
  }

  return value ? 'Yes' : 'No';
}

function formatAndroidAuthenticatorCapability(
  capability: apisKeychain.AndroidAuthenticatorCapability | null | undefined,
) {
  if (!capability) {
    return 'unknown';
  }

  const statusLabel = capability.statusLabel || 'unknown';
  return `${capability.available ? 'Yes' : 'No'} (${statusLabel})`;
}

async function getAndroidBiometricsBuildInfoLines() {
  if (!IS_ANDROID) {
    return [];
  }

  try {
    const keychainState = await apisKeychain.getKeychainDebugState();

    if (keychainState.platform !== 'android') {
      return [];
    }

    const hardware = keychainState.androidBiometricHardware;
    const capabilities = keychainState.androidAuthenticatorCapabilities;

    return [
      'Android Biometrics:',
      `  Supported Type: ${keychainState.supportedBiometryType || '-'}`,
      `  Face Hardware: ${formatBuildInfoBoolean(hardware?.face)}`,
      `  Fingerprint Hardware: ${formatBuildInfoBoolean(
        hardware?.fingerprint,
      )}`,
      `  Legacy Fingerprint Hardware: ${formatBuildInfoBoolean(
        hardware?.legacyFingerprintHardwareDetected,
      )}`,
      `  Legacy Fingerprint Enrolled: ${formatBuildInfoBoolean(
        hardware?.legacyFingerprintEnrolled,
      )}`,
      `  Biometric Permission Gate: ${formatBuildInfoBoolean(
        hardware?.permissionsGranted,
      )}`,
      `  AndroidX Strong/Weak Status: ${
        hardware?.androidXStrongStatusCode ?? 'unknown'
      }/${hardware?.androidXWeakStatusCode ?? 'unknown'}`,
      `  Effective Strong: ${formatBuildInfoBoolean(
        hardware?.effectiveStrongAvailable,
      )} (${hardware?.effectiveStrongSource || 'unknown'})`,
      `  API 29 Fingerprint Prompt Probe: ${formatBuildInfoBoolean(
        hardware?.api29FingerprintPromptProbeEligible,
      )}`,
      `  Iris Hardware: ${formatBuildInfoBoolean(hardware?.iris)}`,
      `  BIOMETRIC_STRONG: ${formatAndroidAuthenticatorCapability(
        capabilities?.biometricStrong,
      )}`,
      `  BIOMETRIC_WEAK: ${formatAndroidAuthenticatorCapability(
        capabilities?.biometricWeak,
      )}`,
      `  STRONG_OR_CREDENTIAL: ${formatAndroidAuthenticatorCapability(
        capabilities?.biometricStrongOrDeviceCredential,
      )}`,
      `  DEVICE_CREDENTIAL: ${formatAndroidAuthenticatorCapability(
        capabilities?.deviceCredential,
      )}`,
      `  Prompt Gate: ${
        capabilities?.apiLevel === 29
          ? hardware?.effectiveStrongAvailable ||
            hardware?.api29FingerprintPromptProbeEligible
            ? 'BIOMETRIC_STRONG -> DEVICE_CREDENTIAL fallback'
            : 'DEVICE_CREDENTIAL'
          : 'BIOMETRIC_STRONG + DEVICE_CREDENTIAL'
      }`,
    ];
  } catch (error) {
    return [
      `Android Biometrics: unavailable (${getBuildInfoErrorMessage(error)})`,
    ];
  }
}

export async function getBuildInfoLines({
  rabbitCodeLen,
}: {
  rabbitCodeLen?: number | null;
} = {}) {
  const androidBiometricsInfos = await getAndroidBiometricsBuildInfoLines();
  const commonInfos = [
    `Build Channel: ${BUILD_CHANNEL}`,
    `Runtime Env: ${APP_RUNTIME_ENV}`,
    !!BUILD_GIT_INFO.BUILD_TIME &&
      `Build Time: ${dayjs(BUILD_GIT_INFO.BUILD_TIME).format(
        'YYYY-MM-DD HH:mm:ss',
      )}`,
    `Commit Hash: ${BUILD_GIT_INFO.BUILD_GIT_HASH}`,
    `rabbit_code_len: ${rabbitCodeLen ?? 'unknown'}`,
    '   ',
    `Hermes Engine: ${IS_HERMES_ENABLED ? 'Enabled' : 'Disabled'}`,
    `Strip Console: ${IS_CONSOLE_STRIPPED ? 'Enabled' : 'Disabled'}`,
    `Worker Thread Switch: ${
      isOnlineWorkerThreadEnabled() ? 'Enabled' : 'Disabled'
    }`,
    `Worker Thread Running: ${isWorkerThreadRunning() ? 'Yes' : 'No'}`,
    describeSetPasswordGuideRollout(),
    androidBiometricsInfos.length > 0 && '   ',
    ...androidBiometricsInfos,
  ];

  const infos = isNonPublicProductionEnv
    ? [
        ...commonInfos,
        '   ',
        !!BUILD_GIT_INFO.BUILD_GIT_HASH_TIME &&
          `Lastest Commit: ${dayjs(BUILD_GIT_INFO.BUILD_GIT_HASH_TIME).format(
            'YYYY-MM-DD HH:mm:ss',
          )}`,
        !!BUILD_GIT_INFO.BUILD_GIT_COMMITOR &&
          `Lastest Commitor: ${BUILD_GIT_INFO.BUILD_GIT_COMMITOR}`,
      ]
    : commonInfos;

  return infos.filter(Boolean) as string[];
}

export function canJoinSetPasswordGuideFromBuildInfo() {
  return !getIsInSetPasswordGuideRollout();
}

export function joinSetPasswordGuideFromBuildInfo() {
  joinSetPasswordGuideRollout();
}

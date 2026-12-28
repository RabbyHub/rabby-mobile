import { NativeModules, Platform } from 'react-native';

import type { ProbeInfo, ProbeStepId, ProbeStepReport } from './types';

type PromptText = { title: string; subtitle: string; cancel: string };

type AuthProbeNativeModule = {
  getInfo(): Promise<ProbeInfo>;
  runWindowStep(
    prompt: 'APP' | 'BIOMETRIC' | 'PASSCODE',
    text: PromptText,
  ): Promise<ProbeStepReport>;
  runEachUseStep(
    strongBox: boolean,
    text: PromptText,
  ): Promise<ProbeStepReport>;
};

/**
 * Only the standalone test app (`fptest` build type) registers this module. In
 * any other build the test has no entry and nothing to run.
 */
function getAuthProbe(): AuthProbeNativeModule | undefined {
  return Platform.OS === 'android' ? NativeModules.RabbyAuthProbe : undefined;
}

/** This build only runs the test: it must not offer to create or import a wallet. */
export function isFingerprintTestApp() {
  return !!getAuthProbe();
}

function requireAuthProbe() {
  const probe = getAuthProbe();
  if (!probe) {
    throw new Error('The fingerprint test is not part of this build');
  }
  return probe;
}

export function getProbeInfo() {
  return requireAuthProbe().getInfo();
}

export async function runProbeStep(
  step: ProbeStepId,
  subtitle: string,
): Promise<ProbeStepReport> {
  const probe = requireAuthProbe();
  const text = { title: 'Rabby fingerprint test', subtitle, cancel: 'Skip' };
  try {
    switch (step) {
      case 'app':
        return await probe.runWindowStep('APP', text);
      case 'fp':
        return await probe.runWindowStep('BIOMETRIC', text);
      case 'pin':
        return await probe.runWindowStep('PASSCODE', text);
      case 'each':
        return await probe.runEachUseStep(false, text);
      case 'each_sb':
        return await probe.runEachUseStep(true, text);
    }
  } catch (error) {
    return {
      stepError: error instanceof Error ? error.message : String(error),
      keys: {},
    };
  }
}

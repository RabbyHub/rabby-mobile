/** What the phone reports. Field names stay clear of the Sentry scrubber's sensitive words. */
export type ProbeInfo = {
  sdk: number;
  patch: string;
  maker: string;
  model: string;
  build: string;
  appBuild: number;
  teeVersion: number;
  strongboxVersion: number;
  hasStrongbox: boolean;
  screenLock: boolean;
  /** androidx BiometricManager.canAuthenticate(BIOMETRIC_STRONG). 0 means ready. */
  strongBiometric: number;
  /** Android 11 and later: the screen lock can be asked for, alone or combined. */
  passcodePrompt: boolean;
  minutesSinceBoot: number;
};

export type ProbeKeyId =
  | 'w5_any_tee'
  | 'w5_any_sb'
  | 'w5_bio_tee'
  | 'w60_any_tee'
  | 'each_tee'
  | 'each_sb';

export type ProbeKeyReport = {
  location?: string;
  createError?: string;
  /** The key already worked before the prompt, so a success proves nothing. */
  openBefore?: boolean;
  okAtMs?: number;
  attempts?: number;
  encryptOk?: boolean;
  /** First failure. It can be set together with `okAtMs`. */
  stage?: string;
  error?: string;
};

export type ProbeStepReport = {
  method?: string;
  promptError?: number;
  rejectedTouches?: number;
  /** Android 15 and later. -1 means the system has no such unlock on record. */
  lastUnlockAgeMs?: number;
  lastUnlockAgeAtEndMs?: number;
  /** The native call itself failed. */
  stepError?: string;
  keys: Partial<Record<ProbeKeyId, ProbeKeyReport>>;
};

export type ProbeStepId =
  /** The prompt the app uses today: fingerprint or screen lock. */
  | 'app'
  /** Fingerprint only. */
  | 'fp'
  /** Fingerprint tied to a single use of the key. */
  | 'each'
  | 'each_sb'
  /** Screen lock only. */
  | 'pin';

export type ProbeSteps = Partial<Record<ProbeStepId, ProbeStepReport>>;

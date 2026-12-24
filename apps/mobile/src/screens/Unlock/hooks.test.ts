import { renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { apisKeychain, apisLock } from '@/core/apis';
import { storeApisBiometrics } from '@/hooks/biometrics';
import { storeApisUnlock, useTipedUserEnableBiometrics } from './hooks';

jest.mock('@/core/apis', () => ({
  apisLock: {
    unlockWalletWithUpdateUnlockTime: jest.fn(),
    throwErrorIfInvalidPwd: jest.fn(),
  },
  apisKeychain: {
    isAuthenticatedByBiometrics: jest.fn(() => true),
    getDefaultBiometricsAuthenticationType: jest.fn(() => 1),
    usesAndroidAuthBoundKey: jest.fn(() => true),
  },
}));

jest.mock('@/hooks/biometrics', () => {
  const toggleBiometrics = jest.fn(async () => true);
  return {
    storeApisBiometrics: { toggleBiometrics },
    useBiometrics: () => ({
      computed: { couldSetupBiometrics: true, settingsAuthEnabled: true },
      toggleBiometrics,
    }),
  };
});
jest.mock('@/components2024/Toast', () => ({ toast: { show: jest.fn() } }));
jest.mock('@/core/storage/mmkv', () => ({
  MMKVStorageStrategy: {},
  zustandByMMKV: () => {
    const { create } = require('zustand');
    return create(() => ({ hasTipedUserEnableBiometrics: true }));
  },
}));

describe('optional biometric repair on password unlock', () => {
  const unlock = jest.mocked(apisLock.unlockWalletWithUpdateUnlockTime);
  const repair = storeApisBiometrics.toggleBiometrics;
  const verify = jest.mocked(apisLock.throwErrorIfInvalidPwd);

  beforeEach(() => {
    jest.clearAllMocks();
    unlock.mockResolvedValue({ error: '' });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    storeApisUnlock.resetUnlocking();
  });

  it('only enrolls on opt-in with a verified password and a live request', async () => {
    let accept = true;
    const alert = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[accept ? 1 : 0].onPress?.();
      });
    const { result, unmount } = renderHook(useTipedUserEnableBiometrics);
    const { tipEnableBiometrics } = result.current;
    const active = () => true;

    await tipEnableBiometrics('input');
    expect(alert).not.toHaveBeenCalled();

    verify.mockRejectedValueOnce(new Error('incorrect'));
    await tipEnableBiometrics('wrong', active);
    jest
      .mocked(apisKeychain.usesAndroidAuthBoundKey)
      .mockReturnValueOnce(false);
    await tipEnableBiometrics('input', active);
    let cancelled = false;
    const pending = tipEnableBiometrics('input', () => !cancelled);
    cancelled = true;
    await pending;
    expect(verify).toHaveBeenCalledTimes(3);
    expect(repair).not.toHaveBeenCalled();

    // A pending or cancelled setup cannot block password unlock or retry.
    let cancelSetup!: (enabled: boolean) => void;
    const setup = new Promise<boolean>(resolve => {
      cancelSetup = resolve;
    });
    jest.mocked(repair).mockReturnValueOnce(setup);
    await tipEnableBiometrics('input', active);
    cancelSetup(false);
    await setup;
    expect(repair).toHaveBeenCalledTimes(1);

    // A declined repair suppresses further offers across screen remounts.
    accept = false;
    alert.mockClear();
    verify.mockClear();
    await tipEnableBiometrics('input', active);
    unmount();
    const next = renderHook(useTipedUserEnableBiometrics);
    await next.result.current.tipEnableBiometrics('input', active);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(verify).not.toHaveBeenCalled();
    expect(repair).toHaveBeenCalledTimes(1);
  });

  it('never treats an overlapping submit as a verified password', async () => {
    const first = storeApisUnlock.unlockApp('input');
    await expect(storeApisUnlock.unlockApp('other')).resolves.toMatchObject({
      skipped: true,
    });
    await first;
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(repair).not.toHaveBeenCalled();
  });
});

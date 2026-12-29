import { act, renderHook } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import { usePendingHardwareGasAccountLogin } from './usePendingHardwareGasAccountLogin';

const mockLogin = jest.fn();
const mockToast = { success: jest.fn(), error: jest.fn() };
const mockAccount = {
  address: '0xAa',
  type: KEYRING_CLASS.MNEMONIC,
  brandName: KEYRING_CLASS.MNEMONIC,
};

jest.mock('@/screens/GasAccount/hooks', () => ({
  useGasAccountInfoV2: () => ({ data: { account: { balance: 5 } } }),
  useGasAccountLogin: () => ({ isLogin: false }),
  useGasAccountMethods: () => ({ login: mockLogin }),
}));
jest.mock('@/screens/GasAccount/hooks/atom', () => ({
  usePendingHardwareAccount: () => ({ address: '0xaA' }),
}));
jest.mock('@/screens/GasAccount/hooks/checkTsx', () => ({
  GAS_ACCOUNT_INSUFFICIENT_TIP: 'insufficient',
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: [mockAccount] }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: {
    success: (message: string) => mockToast.success(message),
    error: (message: string) => mockToast.error(message),
  },
}));

describe('usePendingHardwareGasAccountLogin', () => {
  const onLoggedIn = jest.fn();

  const signIn = async () => {
    const { result } = renderHook(() =>
      usePendingHardwareGasAccountLogin({
        enabled: true,
        currentGasAccountAddress: '0xbb',
        gasAccountCost: {
          balance_is_enough: false,
          chain_not_support: false,
          gas_account_cost: { total_cost: 1 },
        } as any,
        onLoggedIn,
      }),
    );
    let loggedIn: boolean | undefined;
    await act(async () => {
      loggedIn = await result.current.handleSignWithPendingHardware();
    });
    return { loggedIn, result };
  };

  beforeEach(() => jest.clearAllMocks());

  it('reports the login once it is signed', async () => {
    mockLogin.mockResolvedValue('0xsig');

    const { loggedIn } = await signIn();

    expect(loggedIn).toBe(true);
    expect(mockLogin).toHaveBeenCalledWith(mockAccount);
    expect(onLoggedIn).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalledTimes(1);
  });

  it('does not report a login when the unlock is cancelled', async () => {
    mockLogin.mockResolvedValue('');

    const { loggedIn, result } = await signIn();

    expect(loggedIn).toBe(false);
    expect(mockLogin).toHaveBeenCalledTimes(1);
    expect(onLoggedIn).not.toHaveBeenCalled();
    expect(mockToast.success).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(result.current.isLoggingPendingHardware).toBe(false);
  });
});

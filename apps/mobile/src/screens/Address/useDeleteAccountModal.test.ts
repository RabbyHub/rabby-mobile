import { renderHook } from '@testing-library/react-native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { WalletUnlockCancelledError } from '@/utils/walletUnlockError';
import { useDeleteAccountModal } from './useDeleteAccountModal';

const mockShow = jest.fn();
const mockRemoveAccount = jest.fn();
const mockRefreshBalance = jest.fn();
const mockRefreshAccountFlags = jest.fn();
const mockRedirect = jest.fn();
const mockEnterPassphrase = jest.fn();
const mockVerifyPasswordOrUnlock = jest.fn();
const mockGetAllTypedVisibleAccounts = jest.fn();

jest.mock('@/components/AuthenticationModal/AuthenticationModal2024', () => ({
  AuthenticationModal2024: { show: (...args: unknown[]) => mockShow(...args) },
}));
jest.mock('@/core/apis', () => ({
  apisLock: {
    verifyPasswordOrUnlock: (...args: unknown[]) =>
      mockVerifyPasswordOrUnlock(...args),
  },
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  keyringServiceApi: {
    getAllTypedVisibleAccounts: (...args: unknown[]) =>
      mockGetAllTypedVisibleAccounts(...args),
  },
}));
jest.mock('@/hooks/account', () => ({
  storeApiAccounts: {
    removeAccount: (...args: unknown[]) => mockRemoveAccount(...args),
  },
}));
jest.mock('@/hooks/useEnterPassphraseModal', () => ({
  useEnterPassphraseModal: () => mockEnterPassphrase,
}));
jest.mock('@/store/homeBalanceRefresh', () => ({
  refreshHomeBalanceAfterAccountMutation: () => mockRefreshBalance(),
}));
jest.mock('@/utils/navigation', () => ({
  redirectToAddAddressEntry: (...args: unknown[]) => mockRedirect(...args),
}));
jest.mock('@/hooks/useLock', () => ({
  refreshAppLockAccountFlags: () => mockRefreshAccountFlags(),
}));
jest.mock('react-native-haptic-feedback', () => ({ trigger: jest.fn() }));
jest.mock('@/utils/walletUnlock', () => ({
  ...jest.requireActual('@/utils/walletUnlockError'),
  ensureWalletUnlockedForAction: jest.fn(async () => true),
}));
jest.mock('@/utils/i18n', () => ({
  __esModule: true,
  default: { t: (key: string) => key },
}));

const account = {
  address: '0xabcd000000000000000000000000000000001234',
  type: KEYRING_TYPE.LedgerKeyring,
  brandName: KEYRING_TYPE.LedgerKeyring,
};

describe('delete account modal completion', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRemoveAccount.mockResolvedValue(undefined);
    mockRefreshBalance.mockResolvedValue(undefined);
    mockRefreshAccountFlags.mockResolvedValue({ accountState: 'empty' });
    mockEnterPassphrase.mockReset();
    mockVerifyPasswordOrUnlock.mockReset();
    mockVerifyPasswordOrUnlock.mockResolvedValue(undefined);
    mockGetAllTypedVisibleAccounts.mockReset();
  });

  async function confirmDeletion() {
    const onFinished = jest.fn();
    const { result } = renderHook(() => useDeleteAccountModal());
    await result.current({ account, onFinished });
    const modal = mockShow.mock.calls[0][0];
    expect(modal.authType).toEqual(['none']);
    // The confirm action keeps the brand (blue) style, matching production.
    expect(modal.confirmButtonType).toBeUndefined();
    return { finish: () => modal.onFinished(), onFinished };
  }

  it('does not delete an HD account while the passphrase prompt is pending or cancelled', async () => {
    const hdAccount = {
      ...account,
      type: KEYRING_TYPE.HdKeyring,
      brandName: KEYRING_TYPE.HdKeyring,
    };
    mockGetAllTypedVisibleAccounts.mockResolvedValue([
      {
        type: KEYRING_TYPE.HdKeyring,
        accounts: [{ address: hdAccount.address }],
      },
    ]);
    let resolvePassphrase: ((value: string) => void) | undefined;
    let rejectPassphrase: ((error: Error) => void) | undefined;
    mockEnterPassphrase.mockImplementation(
      () =>
        new Promise<string>((resolve, reject) => {
          resolvePassphrase = resolve;
          rejectPassphrase = reject;
        }),
    );

    const onFinished = jest.fn();
    const { result } = renderHook(() => useDeleteAccountModal());
    await result.current({ account: hdAccount, onFinished });
    const modal = mockShow.mock.calls[0][0];
    expect(modal.authType).toEqual(['biometrics', 'password']);

    const validation = modal.validationHandler('wallet-password');
    await Promise.resolve();
    await Promise.resolve();
    expect(mockVerifyPasswordOrUnlock).toHaveBeenCalledWith('wallet-password');
    expect(mockRemoveAccount).not.toHaveBeenCalled();

    rejectPassphrase?.(new Error('cancelled'));
    await expect(validation).rejects.toThrow('cancelled');
    expect(mockRemoveAccount).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();

    // A retried validation that resolves only continues after valid input.
    mockEnterPassphrase.mockResolvedValueOnce('secret');
    await modal.validationHandler('wallet-password');
    await modal.onFinished();
    expect(mockRemoveAccount).toHaveBeenCalledWith(hdAccount);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('handles unlock cancellation without continuing deletion completion', async () => {
    mockRemoveAccount.mockRejectedValue(new WalletUnlockCancelledError());
    const { finish, onFinished } = await confirmDeletion();

    await expect(finish()).resolves.toBeUndefined();

    expect(mockRemoveAccount).toHaveBeenCalledWith(account);
    expect(mockRefreshBalance).not.toHaveBeenCalled();
    expect(mockRefreshAccountFlags).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('preserves actual deletion failures', async () => {
    const error = new Error('Account removal failed');
    mockRemoveAccount.mockRejectedValue(error);
    const { finish, onFinished } = await confirmDeletion();

    await expect(finish()).rejects.toBe(error);

    expect(mockRefreshBalance).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('refreshes and navigates after successful removal', async () => {
    const { finish, onFinished } = await confirmDeletion();

    await expect(finish()).resolves.toBeUndefined();

    expect(mockRefreshBalance).toHaveBeenCalledTimes(1);
    expect(mockRefreshAccountFlags).toHaveBeenCalledTimes(1);
    expect(mockRedirect).toHaveBeenCalledWith({ action: 'resetTo' });
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});

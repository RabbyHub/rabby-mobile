import { renderHook } from '@testing-library/react-native';
import { AuthenticationModal2024 } from '@/components/AuthenticationModal/AuthenticationModal2024';
import * as apiMnemonic from '@/core/apis/mnemonic';
import { useEnterPassphraseModal } from './useEnterPassphraseModal';

const mockShow = jest.fn();
const mockCheckPassphrase = jest.fn();
const mockGetNeedPassphrase = jest.fn();
const mockGetCachedPassphrase = jest.fn();
const mockBindKeyringEvent = jest.fn();
let capturedLockListener: (() => void) | null = null;

jest.mock('@/components/AuthenticationModal/AuthenticationModal2024', () => ({
  AuthenticationModal2024: {
    show: (...args: unknown[]) => mockShow(...args),
  },
}));
jest.mock('@/core/apis/mnemonic', () => ({
  getMnemonicKeyringIfNeedPassphrase: (...args: unknown[]) =>
    mockGetNeedPassphrase(...args),
  getMnemonicKeyringPassphrase: (...args: unknown[]) =>
    mockGetCachedPassphrase(...args),
  checkPassphraseBelongToMnemonic: (...args: unknown[]) =>
    mockCheckPassphrase(...args),
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  bindKeyringEvent: (event: string, listener: () => void) =>
    mockBindKeyringEvent(event, listener),
}));
jest.mock('@/utils/i18n', () => ({
  __esModule: true,
  default: { t: (key: string) => key },
}));

const ADDRESS = '0x0000000000000000000000000000000000000001';

beforeEach(() => {
  jest.clearAllMocks();
  capturedLockListener = null;
  mockShow.mockResolvedValue({ hideModal: jest.fn() });
  mockGetNeedPassphrase.mockResolvedValue(true);
  mockGetCachedPassphrase.mockResolvedValue(undefined);
  mockCheckPassphrase.mockResolvedValue(true);
  mockBindKeyringEvent.mockImplementation(
    (event: string, listener: () => void) => {
      if (event === 'lock') {
        capturedLockListener = listener;
      }
      return Promise.resolve(() => {
        if (capturedLockListener === listener) {
          capturedLockListener = null;
        }
      });
    },
  );
});

async function openPrompt() {
  const { result } = renderHook(() => useEnterPassphraseModal('address'));
  let settled = false;
  let value: string | undefined;
  let error: unknown;
  const pending = result.current(ADDRESS).then(
    next => {
      settled = true;
      value = next;
    },
    err => {
      settled = true;
      error = err;
    },
  );
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  expect(mockShow).toHaveBeenCalledTimes(1);
  const config = mockShow.mock.calls[0][0];
  return {
    config,
    settled: () => settled,
    value: () => value,
    error: () => error,
    pending,
  };
}

it('waits for valid passphrase input instead of resolving on show()', async () => {
  const prompt = await openPrompt();

  expect(prompt.settled()).toBe(false);
  expect(prompt.config.singletonKey).toBe('enter-mnemonic-passphrase');
  expect(prompt.config.allowMultipleInstances).toBe(true);
  expect(prompt.config.authType).toEqual(['password']);

  await prompt.config.validationHandler('secret');
  expect(mockCheckPassphrase).toHaveBeenCalledWith(
    'address',
    ADDRESS,
    'secret',
  );
  expect(prompt.settled()).toBe(false);

  prompt.config.onFinished({ getValidatedPassword: () => 'secret' });
  await prompt.pending;
  expect(prompt.value()).toBe('secret');
  expect(prompt.error()).toBeUndefined();
});

it('rejects an invalid passphrase without finishing', async () => {
  mockCheckPassphrase.mockResolvedValue(false);
  const prompt = await openPrompt();

  await expect(prompt.config.validationHandler('wrong')).rejects.toThrow(
    'page.manageAddress.passphraseError',
  );
  expect(prompt.settled()).toBe(false);
});

it.each(['cancel', 'dismiss', 'lock'] as const)(
  'rejects the pending prompt on %s',
  async reason => {
    const prompt = await openPrompt();

    if (reason === 'cancel') {
      prompt.config.onCancel();
    } else if (reason === 'dismiss') {
      prompt.config.onDismiss();
    } else {
      capturedLockListener?.();
    }

    await prompt.pending;
    expect(prompt.settled()).toBe(true);
    expect(prompt.error()).toBeInstanceOf(Error);
    expect(prompt.value()).toBeUndefined();
  },
);

it('returns a cached passphrase without showing the prompt', async () => {
  mockGetCachedPassphrase.mockResolvedValue('cached');
  const { result } = renderHook(() => useEnterPassphraseModal('address'));

  await expect(result.current(ADDRESS)).resolves.toBe('cached');
  expect(mockShow).not.toHaveBeenCalled();
  expect(mockBindKeyringEvent).not.toHaveBeenCalled();
});

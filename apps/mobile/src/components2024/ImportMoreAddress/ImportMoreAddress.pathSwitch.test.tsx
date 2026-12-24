import React from 'react';
import { TouchableOpacity } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';
import { LedgerKeyring } from '@rabby-wallet/eth-keyring-ledger';
import { LedgerHDPathType } from '@rabby-wallet/eth-keyring-ledger/dist/utils';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { keccak256 } from 'ethereumjs-util';

/**
 * Runs the real list, the real Ledger settings page, the real Ledger API with
 * its queue, and the real Ledger keyring. Only the device is simulated: it
 * answers each HD path with an address derived from the path string.
 */
let mockKeyring: LedgerKeyring;
let mockListProps: any;
let mockSettingProps: any;
let mockConfirmProps: any;
let mockModalProps: any;
let mockSheetProps: any;
let mockListCleared = false;
const mockToastShow = jest.fn((_message: string) => () => {});
const mockResetNavigation = jest.fn();

jest.mock(
  'p-queue/dist',
  () => ({ default: jest.requireActual('p-queue').default }),
  { virtual: true },
);
jest.mock('@/core/apis/keyring', () => ({
  getKeyring: async () => mockKeyring,
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  keyringServiceApi: {
    addNewAccount: (keyring: LedgerKeyring) => keyring.addAccounts(1),
  },
}));
jest.mock('@/core/serviceApi/preference', () => ({
  preferenceServiceApi: { initCurrentAccount: async () => {} },
}));
jest.mock('@/utils/ledger', () => ({ bindLedgerEvents: jest.fn() }));
jest.mock('@/utils/bluetoothPermissions', () => ({
  UpdateFirmwareAlert: jest.fn(),
}));
jest.mock('@ledgerhq/react-native-hw-transport-ble', () => ({
  __esModule: true,
  default: { disconnectDevice: jest.fn() },
}));
jest.mock('@/hooks/ledger/error', () => ({
  ledgerErrorHandler: () => 'OTHER',
  LEDGER_ERROR_CODES: {},
}));
jest.mock('i18next', () => {
  const t = (key: string) => key;
  return { __esModule: true, default: { t }, t };
});
jest.mock('react-i18next', () => {
  const t = (key: string, options?: { brand?: string }) =>
    options?.brand ? `${key}:${options.brand}` : key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/core/apis', () => ({
  apiLedger: jest.requireActual('@/core/apis/ledger'),
}));
jest.mock('@/core/apis/mnemonic', () => ({}));
jest.mock('@/core/utils/secretVault', () => ({}));
jest.mock('@/utils/walletUnlock', () => ({}));
jest.mock('@/utils/navigation', () => ({ replace: jest.fn() }));
jest.mock('@/hooks/navigation', () => ({
  resetNavigationOnTopOfHome: (...args: unknown[]) =>
    mockResetNavigation(...args),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackAddress: 'StackAddress',
    ImportSuccess2024: 'ImportSuccess2024',
  },
}));
jest.mock('@/hooks/account', () => {
  const accounts: unknown[] = [];
  return { useAccounts: () => ({ accounts }) };
});
jest.mock('@/components2024/Toast', () => ({
  toast: {
    show: (message: string) => mockToastShow(message),
    info: jest.fn(),
    success: jest.fn(),
  },
}));
jest.mock('@/components/Typography', () => ({ Text: 'Text' }));
jest.mock('@/assets2024/icons/common/setting-cc.svg', () => 'SettingSVG');
jest.mock('@/components/HDSetting/util', () => ({
  getAccountBalance: async () => 0,
}));
jest.mock('@/components/HDSetting/MainContainer', () => {
  const { atom } = jest.requireActual('jotai');
  return {
    settingAtom: atom({ hdPath: 'LedgerLive', startNumber: 1 }),
    isLoadedAtom: atom(true),
    initAccountsAtom: atom(undefined),
    MainContainer: (props: unknown) => {
      mockSettingProps = props;
      return null;
    },
  };
});
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: (props: unknown) => {
    mockModalProps = props;
    return 'setting-modal';
  },
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/components2024/GlobalBottomSheetModal/types', () => ({
  MODAL_NAMES: { SETTING_LEDGER: 'SETTING_LEDGER' },
}));
jest.mock('./AccountListView', () => ({
  AccountListView: (props: unknown) => {
    mockListProps = props;
    return null;
  },
}));
jest.mock('./LoadFailedSheet', () => ({
  LoadFailedSheet: (props: unknown) => {
    mockSheetProps = props;
    return null;
  },
}));
jest.mock('./LoadingSkeleton', () => ({
  LoadingSkeleton: () => {
    mockListCleared = true;
    mockListProps = undefined;
    return null;
  },
}));
jest.mock('../Button', () => ({
  Button: (props: unknown) => {
    mockConfirmProps = props;
    return null;
  },
}));

const { SettingLedger } =
  require('@/components/HDSetting/SettingLedger') as typeof import('@/components/HDSetting/SettingLedger');
const { ImportMoreAddress } =
  require('./ImportMoreAddress') as typeof import('./ImportMoreAddress');
const { importAddress } =
  require('@/core/apis/ledger') as typeof import('@/core/apis/ledger');

const pathByAddress = new Map<string, string>();
const addressOf = (path: string) => {
  const hdPath = path.replace('m/', '');
  const address = `0x${keccak256(Buffer.from(hdPath))
    .toString('hex')
    .slice(0, 40)}`;
  pathByAddress.set(address, hdPath);
  return address;
};
const listedPaths = () =>
  (mockListProps?.accounts ?? []).map((a: { address: string }) =>
    pathByAddress.get(a.address.toLowerCase()),
  );
const importedPaths = () =>
  Object.values(mockKeyring.accountDetails).map(detail => detail.hdPath);

let failNextRead = false;
// The device answers for this path only once released
let heldPath: string | undefined;
let releaseHeldRead: (() => void) | undefined;

function createLedger() {
  const keyring = new LedgerKeyring({
    getTransport: async () => ({}),
    transportType: 'ble',
  });
  keyring.makeApp = async () => {
    keyring.app = {
      getAddress: async (path: string) => {
        await new Promise(resolve => setTimeout(resolve, 1));
        if (path.replace('m/', '') === heldPath) {
          heldPath = undefined;
          await new Promise<void>(resolve => {
            releaseHeldRead = resolve;
          });
        }
        if (failNextRead) {
          failNextRead = false;
          throw new Error('device error');
        }
        return { address: addressOf(path), publicKey: `pub:${path}` };
      },
    } as unknown as LedgerKeyring['app'];
  };
  return keyring;
}

async function importFromKeyring(hdPathType: LedgerHDPathType, index: number) {
  await mockKeyring.setHDPathType(hdPathType);
  mockKeyring.setAccountToUnlock(index);
  await mockKeyring.addAccounts(1);
}

let showSetting: (visible: boolean) => void;

function Harness({
  type = KEYRING_TYPE.LedgerKeyring,
  brandName = KEYRING_CLASS.HARDWARE.LEDGER,
}: {
  type?: KEYRING_TYPE;
  brandName?: string;
}) {
  const [settingVisible, setSettingVisible] = React.useState(false);
  showSetting = setSettingVisible;
  return (
    <>
      <ImportMoreAddress params={{ type, brandName }} onCancel={() => {}} />
      {settingVisible ? (
        <SettingLedger onDone={setting => mockModalProps.onDone(setting)} />
      ) : null}
    </>
  );
}

async function confirmSetting(
  view: ReturnType<typeof render>,
  setting: { hdPath: LedgerHDPathType; startNumber: number },
  afterConfirm?: () => void,
) {
  await act(async () => {
    view.UNSAFE_getAllByType(TouchableOpacity)[0].props.onPress();
    showSetting(true);
  });
  mockListCleared = false;
  await act(async () => {
    mockSettingProps.onConfirm(setting);
  });
  await act(async () => {
    afterConfirm?.();
  });
  await waitFor(() => expect(mockListCleared).toBe(true));
}

const waitForRows = (count: number) =>
  waitFor(() => expect(listedPaths().length).toBeGreaterThanOrEqual(count), {
    timeout: 5000,
  });

describe('ImportMoreAddress with Ledger', () => {
  let view: ReturnType<typeof render>;

  beforeAll(async () => {
    global.requestIdleCallback = ((cb: () => void) =>
      setTimeout(cb, 0)) as unknown as typeof requestIdleCallback;
    // core/apis/ledger creates its queue in a timer
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockListProps = undefined;
    mockConfirmProps = undefined;
    heldPath = undefined;
    releaseHeldRead = undefined;
    failNextRead = false;
    mockKeyring = createLedger();
    // Connecting a Ledger imports the first Ledger Live address
    await importFromKeyring(LedgerHDPathType.LedgerLive, 0);
  });

  afterEach(() => {
    view?.unmount();
    jest.useRealTimers();
  });

  it('drops the address still loading for the previous HD path', async () => {
    // The device is still reading the third Ledger Live address when the
    // path changes
    heldPath = "44'/60'/2'/0/0";
    view = render(<Harness />);
    await waitForRows(2);
    await waitFor(() => expect(releaseHeldRead).toBeTruthy());

    await confirmSetting(
      view,
      { hdPath: LedgerHDPathType.BIP44, startNumber: 1 },
      () => releaseHeldRead?.(),
    );
    await waitForRows(4);

    expect(listedPaths().slice(0, 4)).toEqual([
      "44'/60'/0'/0/0",
      "44'/60'/0'/0/1",
      "44'/60'/0'/0/2",
      "44'/60'/0'/0/3",
    ]);
    expect(listedPaths()).not.toContain("44'/60'/2'/0/0");
  });

  it('applies the setting while the Ledger gives no answer', async () => {
    jest.useFakeTimers();
    heldPath = "44'/60'/2'/0/0";
    view = render(<Harness />);
    await act(() => jest.advanceTimersByTimeAsync(1_000));
    expect(releaseHeldRead).toBeTruthy();

    // Never released: the settings close anyway and the page asks to retry
    await confirmSetting(view, {
      hdPath: LedgerHDPathType.BIP44,
      startNumber: 1,
    });
    expect(listedPaths()).toEqual([]);
    await act(() => jest.advanceTimersByTimeAsync(13_000));
    expect(mockSheetProps.visible).toBe(true);

    await act(async () => mockSheetProps.onClosed(true));
    await act(() => jest.advanceTimersByTimeAsync(1_000));
    expect(listedPaths().slice(0, 3)).toEqual([
      "44'/60'/0'/0/0",
      "44'/60'/0'/0/1",
      "44'/60'/0'/0/2",
    ]);
  });

  it('starts from the confirmed serial number', async () => {
    view = render(<Harness />);
    await waitForRows(2);

    await confirmSetting(view, {
      hdPath: LedgerHDPathType.BIP44,
      startNumber: 11,
    });
    await waitForRows(2);

    expect(listedPaths().slice(0, 2)).toEqual([
      "44'/60'/0'/0/10",
      "44'/60'/0'/0/11",
    ]);
  });

  it('marks the addresses imported from the new HD path', async () => {
    await importFromKeyring(LedgerHDPathType.Legacy, 1);
    await mockKeyring.setHDPathType(LedgerHDPathType.LedgerLive);
    const legacyAddress = addressOf("44'/60'/0'/1");
    const isMarked = () =>
      mockListProps?.currentAccounts.some(
        (a: { address: string }) => a.address.toLowerCase() === legacyAddress,
      );
    view = render(<Harness />);
    await waitForRows(2);
    expect(isMarked()).toBe(false);

    await confirmSetting(view, {
      hdPath: LedgerHDPathType.Legacy,
      startNumber: 1,
    });

    await waitFor(() => expect(isMarked()).toBe(true));
  });

  it('continues from the failed address after a device error', async () => {
    view = render(<Harness />);
    await waitForRows(3);
    failNextRead = true;
    await waitFor(() => expect(mockSheetProps.visible).toBe(true));
    expect(mockSheetProps.reason).toBe('device error');
    const loadedRows = listedPaths().length;
    await act(async () => mockSheetProps.onClosed(true));
    await waitForRows(loadedRows + 3);

    expect(mockSheetProps.visible).toBe(false);
    expect(mockToastShow).not.toHaveBeenCalled();

    const paths = listedPaths();
    expect(paths).toEqual(paths.map((_, i) => `44'/60'/${i}'/0/0`));
  });

  it('imports the address that was picked', async () => {
    view = render(<Harness />);
    await waitForRows(2);
    await confirmSetting(view, {
      hdPath: LedgerHDPathType.BIP44,
      startNumber: 1,
    });
    await waitForRows(3);

    const picked = mockListProps.accounts[2];
    await act(async () => {
      mockListProps.handleSelectIndex(picked.address, picked.index);
    });
    await waitFor(() => expect(mockConfirmProps).toBeTruthy());
    await act(async () => {
      await mockConfirmProps.onPress();
    });

    expect(importedPaths()).toEqual(["m/44'/60'/0'/0/0", "m/44'/60'/0'/0/2"]);
    expect(mockResetNavigation).toHaveBeenCalledWith(
      'StackAddress',
      expect.objectContaining({
        params: expect.objectContaining({ address: [picked.address] }),
      }),
    );
  });

  it('names the hardware wallet as the source', async () => {
    view = render(<Harness />);
    await waitForRows(1);

    view.getByText('page.newAddress.hd.addMoreWalletTitle:Ledger');
    expect(mockListProps.title).toBe('Ledger');
  });

  it.each([
    [KEYRING_TYPE.OneKeyKeyring, 'OneKey'],
    [KEYRING_TYPE.TrezorKeyring, 'Trezor'],
    [KEYRING_TYPE.KeystoneKeyring, 'Keystone'],
  ])('shows the brand of %s', (type, brand) => {
    view = render(<Harness type={type} brandName={type} />);

    view.getByText(`page.newAddress.hd.addMoreWalletTitle:${brand}`);
  });

  it('keeps the seed phrase wording for a seed phrase', () => {
    view = render(
      <Harness
        type={KEYRING_TYPE.HdKeyring}
        brandName={KEYRING_CLASS.MNEMONIC}
      />,
    );

    view.getByText('page.newAddress.seedPhrase.addMoreWalletTitle');
  });

  it('imports nothing when the index derives another address', async () => {
    await mockKeyring.setHDPathType(LedgerHDPathType.BIP44);

    await expect(importAddress(7, addressOf("44'/60'/7'/0/0"))).rejects.toThrow(
      'page.newAddress.ledger.error.address_mismatch',
    );

    expect(importedPaths()).toEqual(["m/44'/60'/0'/0/0"]);
  });
});

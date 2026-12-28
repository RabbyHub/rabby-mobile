import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import type { IProtocolItem, IProtocolPortfolio } from '@/store/protocols';
import { FullDefiRenderItem } from './FullDefiRenderItem';

const mockOpenTab = jest.fn();
const mockUseBrowser = jest.fn(() => {
  throw new Error('useBrowser should not be called inside FullDefiRenderItem');
});
const mockUseAccounts = jest.fn(() => {
  throw new Error('useAccounts should not be called inside ProtocolMoreItem');
});
const mockUseMyAccounts = jest.fn(() => {
  throw new Error('useMyAccounts should not be called inside protocolConfig');
});
const mockNavigateToPreferredPerps = jest.fn().mockResolvedValue(undefined);
const mockUpdateSpecificProtocol = jest.fn();
const mockEnsureDappServiceReady = jest.fn().mockResolvedValue(undefined);
const mockPatchDappsSync = jest.fn();
const mockPortfolioMounts = jest.fn();
const mockPortfolioUnmounts = jest.fn();

jest.mock('@/hooks/theme', () => {
  const colors = new Proxy({}, { get: () => '#123456' });
  return {
    useTheme2024: ({ getStyle }: any) => ({
      colors2024: colors,
      styles: getStyle.getStyles({
        colors2024: colors,
        classicalColors: colors,
        isLight: false,
      }),
    }),
  };
});
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyles: unknown) => ({ getStyles }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/AssetAvatar', () => ({ AssetAvatar: () => null }));
jest.mock('@/components/AppStatusBar', () => ({
  useSafeSetNavigationOptions: () => ({ navigation: { navigate: jest.fn() } }),
}));
jest.mock('../AccountOverview', () => ({ AccountOverview: () => null }));
jest.mock('../DappActions', () => ({
  DappActions: () => null,
}));
jest.mock('../DappActions/hook', () => ({
  parseActionAbi: () => ({ name: 'withdraw' }),
  isBlacklistMethodName: () => false,
  isWhitelistSpender: () => true,
}));
jest.mock('@/assets2024/icons/home/jump-cc.svg', () => () => {
  const ReactNative = require('react-native');
  return <ReactNative.Text>jump-icon</ReactNative.Text>;
});
jest.mock('@/assets/icons/home/defi-expand.svg', () => () => null);
jest.mock('@/assets/icons/protocols/hyper-icon-bg.svg', () => () => null);
jest.mock('@/hooks/browser/useBrowser', () => ({
  browserApis: {
    openTab: (...args: unknown[]) => mockOpenTab(...args),
  },
  useBrowser: () => mockUseBrowser(),
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => mockUseAccounts(),
  useMyAccounts: () => mockUseMyAccounts(),
}));
jest.mock('@/core/apis/account', () => {
  const {
    KEYRING_CLASS: KeyringClass,
  } = require('@rabby-wallet/keyring-utils');
  return {
    isMyAccount: (account: { type: string }) =>
      account.type !== KeyringClass.WATCH &&
      account.type !== KeyringClass.GNOSIS &&
      account.type !== KeyringClass.WALLETCONNECT,
  };
});
jest.mock('@/hooks/perps/navigation/navigateToPreferredPerps', () => ({
  navigateToPreferredPerps: (...args: unknown[]) =>
    mockNavigateToPreferredPerps(...args),
}));
jest.mock('../../hooks/history', () => ({
  resetFetchHistoryTxCount: jest.fn(),
}));
jest.mock('@/core/serviceApi/dapp', () => ({
  ensureDappServiceReady: () => mockEnsureDappServiceReady(),
  patchDappsSync: (...args: unknown[]) => mockPatchDappsSync(...args),
}));
jest.mock('@/utils/chain', () => ({
  findChain: () => ({ enum: 'ETH' }),
}));
jest.mock('@/utils/math', () => ({
  formatAssetNetworth: (v: number) => `$${v}`,
}));
jest.mock('@/utils/number', () => ({
  formatUsdValue: (v: number) => `$${v}`,
}));
jest.mock('@/utils/address', () => ({
  ellipsisAddress: (addr: string) => addr,
}));
jest.mock('@/utils/text', () => ({
  ellipsisOverflowedText: (text: string) => text,
}));
jest.mock('../../utils/appchain', () => ({
  isAppChain: () => false,
}));
jest.mock('@/store/protocols', () => ({
  __esModule: true,
  default: {
    getState: () => ({
      updateSpecificProtocol: mockUpdateSpecificProtocol,
    }),
  },
}));

jest.mock('../../portfolios', () => {
  const ReactLib = require('react');
  const ReactNative = require('react-native');
  const createTemplate = (label: string) => {
    return ({ data }: { data: IProtocolPortfolio }) => {
      ReactLib.useEffect(() => {
        mockPortfolioMounts(label, data.id);
        return () => {
          mockPortfolioUnmounts(label, data.id);
        };
      }, []);
      return ReactLib.createElement(
        ReactNative.Text,
        null,
        `${label}:${data.id}:${data.netWorth}`,
      );
    };
  };

  return {
    __esModule: true,
    default: {
      Common: createTemplate('common'),
      Lending: createTemplate('lending'),
      Locked: createTemplate('locked'),
      LeveragedFarming: createTemplate('leveraged_farming'),
      Vesting: createTemplate('vesting'),
      Reward: createTemplate('reward'),
      OptionsSeller: createTemplate('options_seller'),
      Unsupported: createTemplate('unsupported'),
      Perpetuals: createTemplate('perpetuals'),
      NftCommon: createTemplate('nft_common'),
      NftLending: createTemplate('nft_lending'),
      NftFraction: createTemplate('nft_fraction'),
      NftP2PLender: createTemplate('nft_p2p_lender'),
      NftP2PBorrower: createTemplate('nft_p2p_borrower'),
      Prediction: createTemplate('prediction'),
    },
  };
});

const ADDRESS = '0x1111111111111111111111111111111111111111';

const createAccount = (
  type: KEYRING_TYPE = KEYRING_TYPE.SimpleKeyring,
): KeyringAccountWithAlias =>
  ({
    address: ADDRESS,
    type,
    brandName: type,
    aliasName: 'Wallet 1',
  } as KeyringAccountWithAlias);

const createPortfolio = (
  id: string,
  netWorth: number,
  detailTypes: string[] = ['common'],
): IProtocolPortfolio =>
  ({
    id,
    name: 'Pool',
    netWorth,
    _sumTokenRealUsdValue: netWorth,
    _originPortfolio: {
      detail_types: detailTypes,
      detail: {},
      withdraw_actions: [],
    },
  } as unknown as IProtocolPortfolio);

const createProtocol = (
  portfolios: IProtocolPortfolio[],
  overrides: Partial<IProtocolItem> = {},
): IProtocolItem =>
  ({
    id: 'aave3',
    name: 'Aave V3',
    logo: 'https://example.com/aave.png',
    chain: 'eth',
    site_url: 'https://app.aave.com',
    owner_addr: ADDRESS,
    netWorth: portfolios.reduce((sum, item) => sum + item.netWorth, 0),
    _portfolios: portfolios,
    ...overrides,
  } as IProtocolItem);

describe('FullDefiRenderItem & ProtocolMoreItem', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('opens site via static browserApis.openTab without subscribing to browser or account hooks', async () => {
    const account = createAccount();
    const protocol = createProtocol([createPortfolio('pool-1', 100)]);

    const view = render(
      <FullDefiRenderItem data={protocol} account={account} defaultExpand />,
    );

    expect(mockUseBrowser).not.toHaveBeenCalled();
    expect(mockUseAccounts).not.toHaveBeenCalled();
    expect(mockUseMyAccounts).not.toHaveBeenCalled();

    fireEvent.press(view.getByText('jump-icon'));

    await waitFor(() => {
      expect(mockOpenTab).toHaveBeenCalledWith('https://app.aave.com');
    });
  });

  it('updates portfolio netWorth in place without unmounting or remounting', () => {
    const account = createAccount();
    const initialProtocol = createProtocol([createPortfolio('pool-1', 100)]);

    const view = render(
      <FullDefiRenderItem
        data={initialProtocol}
        account={account}
        defaultExpand
      />,
    );

    expect(view.getByText('common:pool-1:100')).toBeTruthy();
    expect(mockPortfolioMounts).toHaveBeenCalledTimes(1);
    expect(mockPortfolioUnmounts).not.toHaveBeenCalled();

    const updatedProtocol = createProtocol([createPortfolio('pool-1', 150)]);
    view.rerender(
      <FullDefiRenderItem
        data={updatedProtocol}
        account={account}
        defaultExpand
      />,
    );

    expect(view.getByText('common:pool-1:150')).toBeTruthy();
    expect(mockPortfolioMounts).toHaveBeenCalledTimes(1);
    expect(mockPortfolioUnmounts).not.toHaveBeenCalled();
  });

  it('keeps keys unique when multiple portfolios share the same id', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const account = createAccount();
    const protocol = createProtocol([
      createPortfolio('shared-pool', 200),
      createPortfolio('shared-pool', 50),
    ]);

    try {
      const view = render(
        <FullDefiRenderItem data={protocol} account={account} defaultExpand />,
      );

      expect(view.getByText('common:shared-pool:200')).toBeTruthy();
      expect(view.getByText('common:shared-pool:50')).toBeTruthy();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('selects the last supported template without mutating detail_types across renders', () => {
    const account = createAccount();
    const detailTypes = ['common', 'lending'];
    const protocol = createProtocol([
      createPortfolio('pool-1', 100, detailTypes),
    ]);

    const view = render(
      <FullDefiRenderItem data={protocol} account={account} defaultExpand />,
    );

    expect(view.getByText('lending:pool-1:100')).toBeTruthy();
    expect(detailTypes).toEqual(['common', 'lending']);

    const nextProtocol = createProtocol([
      createPortfolio('pool-1', 120, detailTypes),
    ]);
    view.rerender(
      <FullDefiRenderItem
        data={nextProtocol}
        account={account}
        defaultExpand
      />,
    );

    expect(view.getByText('lending:pool-1:120')).toBeTruthy();
    expect(detailTypes).toEqual(['common', 'lending']);
  });

  it('updates hyperliquid Manage button reactively from account prop without useMyAccounts', () => {
    const watchAccount = createAccount(KEYRING_TYPE.WatchAddressKeyring);
    const ownedAccount = createAccount(KEYRING_TYPE.SimpleKeyring);
    const protocol = createProtocol(
      [createPortfolio('hl-perp-1', 500, ['perpetuals'])],
      {
        id: 'hyperliquid',
        name: 'Hyperliquid',
      },
    );

    const view = render(
      <FullDefiRenderItem
        data={protocol}
        account={watchAccount}
        defaultExpand
      />,
    );

    expect(view.queryByText('component.portfolios.manage')).toBeNull();
    expect(mockUseMyAccounts).not.toHaveBeenCalled();

    view.rerender(
      <FullDefiRenderItem
        data={protocol}
        account={ownedAccount}
        defaultExpand
      />,
    );

    expect(view.getByText('component.portfolios.manage')).toBeTruthy();
    expect(mockUseMyAccounts).not.toHaveBeenCalled();
  });

  it('falls back to unsupported template when detail_types contains Object.prototype keys', () => {
    const account = createAccount();
    const protocol = createProtocol([
      createPortfolio('proto-1', 100, ['toString', 'constructor']),
    ]);

    const view = render(
      <FullDefiRenderItem data={protocol} account={account} defaultExpand />,
    );

    expect(view.getByText('unsupported:proto-1:100')).toBeTruthy();
  });

  it('keeps portfolio mounted when only account address casing changes', () => {
    const checksumAccount = {
      ...createAccount(),
      address: '0xAaAa111111111111111111111111111111111111',
    };
    const lowerAccount = {
      ...createAccount(),
      address: '0xaaaa111111111111111111111111111111111111',
    };
    const protocol = createProtocol([createPortfolio('pool-1', 100)]);

    const view = render(
      <FullDefiRenderItem
        data={protocol}
        account={checksumAccount}
        defaultExpand
      />,
    );

    expect(mockPortfolioMounts).toHaveBeenCalledTimes(1);
    expect(mockPortfolioUnmounts).not.toHaveBeenCalled();

    view.rerender(
      <FullDefiRenderItem
        data={protocol}
        account={lowerAccount}
        defaultExpand
      />,
    );

    expect(mockPortfolioMounts).toHaveBeenCalledTimes(1);
    expect(mockPortfolioUnmounts).not.toHaveBeenCalled();
  });
});

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import BigNumber from 'bignumber.js';
import React from 'react';
import { TextInput as NativeTextInput } from 'react-native';
import type { Account } from '@/core/startupServices/preference';
import type { ITokenItem } from '@/store/tokens';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';

const mockGasMarketV2 = jest.fn();
const mockGetPerpBridgeQuote = jest.fn();
const mockGetPerpsBridgeIsSupportToken = jest.fn();
const mockGetToken = jest.fn();
const mockUsePerpsDeposit = jest.fn();
let mockSupportMiniApproval = false;
let mockLatestOnSelectToken: ((token: ITokenItem) => Promise<void>) | undefined;
let mockLatestUnsupportedModalProps: {
  visible: boolean;
  token?: ITokenItem | null;
} = { visible: false };

const mockChains: Record<
  string,
  {
    id: number;
    serverId: string;
    enum: string;
    nativeTokenAddress: string;
    nativeTokenDecimals: number;
  }
> = {
  matic: {
    id: 137,
    serverId: 'matic',
    enum: 'POLYGON',
    nativeTokenAddress: 'matic',
    nativeTokenDecimals: 18,
  },
  bsc: {
    id: 56,
    serverId: 'bsc',
    enum: 'BSC',
    nativeTokenAddress: 'bsc',
    nativeTokenDecimals: 18,
  },
  arb: {
    id: 42161,
    serverId: 'arb',
    enum: 'ARBITRUM',
    nativeTokenAddress: 'arb',
    nativeTokenDecimals: 18,
  },
  hyper: {
    id: 999,
    serverId: 'hyper',
    enum: 'HYPER',
    nativeTokenAddress: 'hyper',
    nativeTokenDecimals: 18,
  },
};

jest.mock('@/components', () => ({ AssetAvatar: () => null }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/Tip', () => ({ Tip: () => null }));
jest.mock('@/components2024/Button', () => ({ Button: () => null }));
jest.mock('@/components2024/AuthButton', () => () => null);
jest.mock('@/components2024/Toast', () => ({
  toast: { error: jest.fn(), info: jest.fn(), show: jest.fn() },
}));
jest.mock('@/components/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      (props: object, ref: React.Ref<unknown>) => {
        ReactModule.useImperativeHandle(ref, () => ({
          present: jest.fn(),
          close: jest.fn(),
          dismiss: jest.fn(),
        }));
        return ReactModule.createElement(require('react-native').View, props);
      },
    ),
  };
});
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetScrollView: require('react-native').ScrollView,
  BottomSheetTextInput: require('react-native').TextInput,
}));
jest.mock('@rneui/themed', () => ({ Skeleton: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (ctx: object) => object }) => {
    const colorsTurbo = require('@/constant/theme').ThemeColorsTurbo.light;
    return {
      colorsTurbo,
      isLight: true,
      styles: getStyle({
        colorsTurbo,
        isLight: true,
        safeAreaInsets: { bottom: 0 },
      }),
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (factory: unknown) => factory,
}));
jest.mock('@/utils/number', () => ({
  formatPerpsUsdValue: String,
  formatUsdValue: String,
}));
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: false }));
jest.mock('../../hooks/usePerpsDeposit', () => ({
  usePerpsDeposit: (params: unknown) => mockUsePerpsDeposit(params),
}));
jest.mock('@/components2024/MiniSignV2/state/SignatureManager', () => ({
  MINI_SIGN_ERROR: { USER_CANCELLED: 'User cancelled' },
}));
jest.mock('@/components2024/MiniSignV2/components/DepositGasRow', () => ({
  DepositGasRow: () => null,
}));
jest.mock('@/core/request', () => ({
  openapi: {
    gasMarketV2: (...args: unknown[]) => mockGasMarketV2(...args),
    getPerpBridgeQuote: (...args: unknown[]) => mockGetPerpBridgeQuote(...args),
    getPerpsBridgeIsSupportToken: (...args: unknown[]) =>
      mockGetPerpsBridgeIsSupportToken(...args),
    getToken: (...args: unknown[]) => mockGetToken(...args),
  },
}));
jest.mock('@/core/depositBridgeValidation', () => ({
  validatePerpsDepositBridgeQuote: jest.fn(),
}));
jest.mock('@/constant/swap', () => ({
  ETH_USDT_CONTRACT: '0xdac17f958d2ee523a2206206994597c13d831ec7',
}));
jest.mock('@/core/apis', () => ({ apisPerps: {} }));
jest.mock('@/core/apis/sendRequest', () => ({
  abiCoder: { encodeFunctionCall: () => '0x' },
}));
jest.mock('@/core/apis/provider', () => ({
  getERC20Allowance: jest.fn(async () => '1000000000000000000000000000'),
}));
jest.mock('@/core/apis/approvals', () => ({ approveToken: jest.fn() }));
jest.mock('@/utils/account', () => ({
  isAccountSupportDirectSign: () => false,
  isAccountSupportMiniApproval: () => mockSupportMiniApproval,
}));
jest.mock('@/utils/chain', () => ({
  findChain: ({ serverId }: { serverId?: string }) =>
    (serverId && mockChains[serverId]) || null,
  findChainByServerID: (serverId?: string) =>
    (serverId && mockChains[serverId]) || null,
}));
jest.mock('@/utils/token', () => ({
  getTokenSymbol: (token?: { symbol?: string }) => token?.symbol || 'USDC',
  tokenItemToITokenItem: (token: unknown) => token,
}));
jest.mock('@/screens/Transaction/components/SkeletonCard', () => ({
  Linear: () => null,
}));
jest.mock('@/screens/Swap/utils', () => ({
  tokenAmountBn: (token?: { amount?: number }) => {
    const BN = require('bignumber.js').default || require('bignumber.js');
    return new BN(token?.amount ?? 0);
  },
}));
jest.mock('@/screens/Swap/hooks/twoStepSwap', () => ({
  useTwoStepSwap: () => ({ shouldTwoStep: false }),
}));
jest.mock('@/core/utils/reexports', () => ({
  zCreate: require('zustand').create,
  zMutative: require('zustand-mutative').mutative,
}));
jest.mock('@/store/tokens', () => ({
  __esModule: true,
  default: {
    getState: () => ({
      tokenListMap: {},
      getTokenList: jest.fn(),
    }),
  },
  buildTokenEntityId: (token: { chain: string; id: string }) =>
    `${token.chain}:${token.id}`,
  EMPTY_TOKEN_ENTITY_IDS: [],
  useTokenIndexStore: Object.assign(
    (selector: (state: object) => unknown) => selector({ addressTokenIds: {} }),
    {
      getState: () => ({ syncFromTokenListMap: jest.fn() }),
    },
  ),
  tokenEntityResourceStore: {
    upsertTokens: jest.fn(),
    getValue: () => undefined,
    useStore: (selector: (state: object) => unknown) =>
      selector({ metaMap: {} }),
  },
}));
jest.mock('./PerpsSelectTokenPopup', () => ({
  getPerpsDepositTokenFromRow: () => null,
  PerpsSelectTokenPopup: ({
    onSelect,
  }: {
    onSelect: (token: ITokenItem) => Promise<void>;
  }) => {
    mockLatestOnSelectToken = onSelect;
    return null;
  },
}));
jest.mock('./PerpsDepositTokenModal', () => ({
  PerpsDepositTokenModal: (props: {
    visible: boolean;
    token?: ITokenItem | null;
  }) => {
    mockLatestUnsupportedModalProps = props;
    return null;
  },
}));
jest.mock('@/assets/icons/swap', () => ({ RcIconSwapBottomArrow: () => null }));
jest.mock('@/assets/icons/common', () => ({
  RcIconInfoFill1CC: () => null,
  RcIconInfoFillCC: () => null,
}));

import { PerpsDepositPopup } from './index';

const makeNativeToken = (
  chain: 'matic' | 'bsc',
  symbol: string,
  amount: number,
  price: number,
): ITokenItem =>
  ({
    id: chain,
    chain,
    symbol,
    name: symbol,
    decimals: 18,
    amount,
    price,
    is_core: true,
    raw_amount_hex_str: `0x${new BigNumber(amount)
      .times(1e18)
      .integerValue()
      .toString(16)}`,
  } as unknown as ITokenItem);

const polygonNative = makeNativeToken('matic', 'POL', 100, 1); // $100
const bscNative = makeNativeToken('bsc', 'BNB', 1, 600); // $600
const bscUsdt = {
  id: '0x55d398326f99059ff775485246999027b3197955',
  chain: 'bsc',
  symbol: 'USDT',
  name: 'USDT',
  decimals: 18,
  amount: 200,
  price: 1,
  is_core: true,
  raw_amount_hex_str: `0x${new BigNumber(200).times(1e18).toString(16)}`,
} as unknown as ITokenItem;

const walletConnectAccount = {
  address: '0xa79071aece32299b8a001a6d271ccc4c817f386b',
  type: 'WalletConnectKeyring',
  brandName: 'WalletConnect',
} as Account;

describe('PerpsDepositPopup cross-chain gas & token selection guards', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockSupportMiniApproval = false;
    mockLatestOnSelectToken = undefined;
    mockLatestUnsupportedModalProps = { visible: false };
    mockUsePerpsDeposit.mockReturnValue({
      handleDeposit: jest.fn(),
      signer: { supported: false, hasCurrentGasResult: false },
    });
    mockGetToken.mockImplementation(
      async (_addr: string, chain: string, id: string) => {
        if (chain === 'matic' && id === 'matic') {
          return polygonNative;
        }
        if (chain === 'bsc' && id === 'bsc') {
          return bscNative;
        }
        if (chain === 'bsc' && id === bscUsdt.id) {
          return bscUsdt;
        }
        return {
          id,
          chain,
          symbol: 'USDC',
          decimals: 6,
          amount: 0,
          price: 1,
        };
      },
    );
    mockGetPerpsBridgeIsSupportToken.mockResolvedValue({ success: true });
    mockGetPerpBridgeQuote.mockImplementation(
      async ({ from_chain_id }: { from_chain_id: string }) => ({
        approve_contract_id: '0x0000000000000000000000000000000000000001',
        to_token_amount: 10,
        tx: {
          from: walletConnectAccount.address,
          to: '0x0000000000000000000000000000000000000002',
          value: '0x0',
          data: '0x1234',
          chainId: mockChains[from_chain_id].id,
        },
      }),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const getLatestDepositHookArgs = () =>
    mockUsePerpsDeposit.mock.calls.at(-1)?.[0] as
      | { txs: Tx[]; active: boolean; chainServerId?: string }
      | undefined;

  const getLatestPreparedTxs = (): Tx[] =>
    getLatestDepositHookArgs()?.txs ?? [];

  it('reserves native gas on Max without forcing custom gasPrice or isBridge onto bridgeTx', async () => {
    mockGasMarketV2.mockImplementation(
      async ({ chainId }: { chainId: string }) => [
        {
          level: 'normal',
          // Polygon: 510 Gwei; BSC: 0.05 Gwei
          price: chainId === 'matic' ? 510_000_000_000 : 50_000_000,
        },
      ],
    );

    render(
      <PerpsDepositPopup
        account={walletConnectAccount}
        onClose={jest.fn()}
        visible
      />,
    );
    await act(async () => {});

    await act(async () => {
      await mockLatestOnSelectToken!(polygonNative);
    });

    // Click Max on Polygon native token -> reserves 510 Gwei * 2,000,000 = 1.02 POL ($98.98)
    await act(async () => {
      fireEvent.press(screen.getByText('Max'));
    });
    await act(async () => {
      jest.advanceTimersByTime(350);
    });

    expect(screen.UNSAFE_getByType(NativeTextInput).props.value).toBe('$98.98');
    const polygonTxs = getLatestPreparedTxs();
    expect(polygonTxs).toHaveLength(1);
    expect(polygonTxs[0].chainId).toBe(137);
    expect(polygonTxs[0].gasPrice).toBeUndefined();
    expect(
      (polygonTxs[0] as Tx & { isBridge?: boolean }).isBridge,
    ).toBeUndefined();

    // Switch to BSC USDT and enter $20 manually -> clean BSC tx without Polygon gasPrice
    await act(async () => {
      await mockLatestOnSelectToken!(bscUsdt);
    });
    await act(async () => {
      fireEvent.changeText(screen.UNSAFE_getByType(NativeTextInput), '$20');
    });
    await act(async () => {
      jest.advanceTimersByTime(350);
    });

    const bscTxs = getLatestPreparedTxs();
    expect(bscTxs).toHaveLength(1);
    expect(bscTxs[0].chainId).toBe(56);
    expect(bscTxs[0].gasPrice).toBeUndefined();
    expect((bscTxs[0] as Tx & { isBridge?: boolean }).isBridge).toBeUndefined();
  });

  it('reuses in-flight chain gasMarketV2 and suspends stale batch submission while Max awaits gas', async () => {
    let resolveBscGas!: (value: { level: string; price: number }[]) => void;
    mockGasMarketV2.mockImplementation(({ chainId }: { chainId: string }) => {
      if (chainId === 'matic') {
        return Promise.resolve([{ level: 'normal', price: 510_000_000_000 }]);
      }
      if (chainId === 'bsc') {
        return new Promise(resolve => {
          resolveBscGas = resolve;
        });
      }
      return Promise.resolve([{ level: 'normal', price: 100_000_000 }]);
    });

    render(
      <PerpsDepositPopup
        account={walletConnectAccount}
        onClose={jest.fn()}
        visible
      />,
    );
    await act(async () => {});

    // Load Polygon gasList (510 Gwei) into useAsync state first
    await act(async () => {
      await mockLatestOnSelectToken!(polygonNative);
    });

    // Switch to BSC BNB while BSC gasMarketV2 stays pending
    await act(async () => {
      await mockLatestOnSelectToken!(bscNative);
    });

    // Prepare an existing $20 batch on BSC first
    await act(async () => {
      fireEvent.changeText(screen.UNSAFE_getByType(NativeTextInput), '$20');
    });
    await act(async () => {
      jest.advanceTimersByTime(350);
    });
    expect(getLatestDepositHookArgs()?.active).toBe(true);
    expect(getLatestPreparedTxs()).toHaveLength(1);

    // Click Max while BSC gasMarketV2 is still in-flight:
    // 1) must pause stale $20 submission immediately (active -> false)
    // 2) must reuse the single in-flight BSC gasMarketV2 request instead of firing a second one
    let maxPromise!: Promise<void>;
    act(() => {
      maxPromise = Promise.resolve(fireEvent.press(screen.getByText('Max')));
    });

    expect(getLatestDepositHookArgs()?.active).toBe(false);
    const bscGasCalls = mockGasMarketV2.mock.calls.filter(
      ([arg]) => arg?.chainId === 'bsc',
    );
    expect(bscGasCalls).toHaveLength(1);

    // Resolve BSC gas at 0.05 Gwei (0.0001 BNB = $0.06 fee -> $599.94)
    await act(async () => {
      resolveBscGas([{ level: 'normal', price: 50_000_000 }]);
      await maxPromise;
    });
    await act(async () => {
      jest.advanceTimersByTime(350);
    });

    const input = screen.UNSAFE_getByType(NativeTextInput);
    expect(input.props.value).toBe('$599.94');
    expect(getLatestDepositHookArgs()?.active).toBe(true);
    const bscTxs = getLatestPreparedTxs();
    expect(bscTxs).toHaveLength(1);
    expect(bscTxs[0].chainId).toBe(56);
    expect(bscTxs[0].gasPrice).toBeUndefined();
    expect((bscTxs[0] as Tx & { isBridge?: boolean }).isBridge).toBeUndefined();
  });

  it('passes active chainServerId to usePerpsDeposit and clears it when hidden', async () => {
    mockGasMarketV2.mockResolvedValue([{ level: 'normal', price: 50_000_000 }]);
    const view = render(
      <PerpsDepositPopup
        account={walletConnectAccount}
        onClose={jest.fn()}
        visible
      />,
    );
    await act(async () => {});

    await act(async () => {
      await mockLatestOnSelectToken!(bscUsdt);
    });
    expect(mockUsePerpsDeposit.mock.calls.at(-1)?.[0]).toMatchObject({
      chainServerId: 'bsc',
    });

    view.rerender(
      <PerpsDepositPopup
        account={walletConnectAccount}
        onClose={jest.fn()}
        visible={false}
      />,
    );
    expect(mockUsePerpsDeposit.mock.calls.at(-1)?.[0]).toMatchObject({
      chainServerId: undefined,
    });
  });

  it('ignores stale getPerpsBridgeIsSupportToken responses after switching to a supported token', async () => {
    mockGasMarketV2.mockResolvedValue([{ level: 'normal', price: 50_000_000 }]);
    let resolveUnsupportedCheck!: (res: { success: boolean }) => void;
    const unsupportedToken = {
      ...bscUsdt,
      id: '0x000000000000000000000000000000000000dead',
      symbol: 'RARE',
    } as unknown as ITokenItem;

    mockGetPerpsBridgeIsSupportToken.mockImplementation(
      ({ token_id }: { token_id: string }) => {
        if (token_id === unsupportedToken.id) {
          return new Promise(resolve => {
            resolveUnsupportedCheck = resolve;
          });
        }
        return Promise.resolve({ success: true });
      },
    );

    render(
      <PerpsDepositPopup
        account={walletConnectAccount}
        onClose={jest.fn()}
        visible
      />,
    );
    await act(async () => {});

    // Pick unsupported token A (support check stays in-flight)
    let firstSelect!: Promise<void>;
    act(() => {
      firstSelect = mockLatestOnSelectToken!(unsupportedToken);
    });
    await act(async () => {});

    // Quickly switch to supported token B before token A's check resolves
    await act(async () => {
      await mockLatestOnSelectToken!(bscUsdt);
    });

    // Now token A's check resolves { success: false }
    await act(async () => {
      resolveUnsupportedCheck({ success: false });
      await firstSelect;
    });

    expect(mockLatestUnsupportedModalProps.visible).toBe(false);
  });
});

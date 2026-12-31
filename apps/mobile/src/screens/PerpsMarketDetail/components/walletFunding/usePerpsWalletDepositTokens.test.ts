import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  ARB_USDC_TOKEN_ID,
  ARB_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import { usePerpsWalletDepositTokens } from './usePerpsWalletDepositTokens';

const mockGetToken = jest.fn();
const mockGetUserRole = jest.fn();
const mockGetTokenList = jest.fn();
const mockSyncFromTokenListMap = jest.fn();

const mockResourceState: {
  valueMap: Record<string, any>;
  metaMap: Record<string, { version: number }>;
} = {
  valueMap: {},
  metaMap: {},
};
const mockListeners = new Set<() => void>();
const notifyResourceListeners = () => {
  mockListeners.forEach(fn => fn());
};

const mockUpsertTokens = jest.fn((tokens: any[]) => {
  for (const token of tokens) {
    const id = `${token.owner_addr.toLowerCase()}:${token.chain.toLowerCase()}:${token.id.toLowerCase()}`;
    const prevVersion = mockResourceState.metaMap[id]?.version || 0;
    mockResourceState.valueMap[id] = token;
    mockResourceState.metaMap[id] = {
      version: prevVersion + 1,
    };
  }
  notifyResourceListeners();
});

const mockAddressTokenIds: Record<string, string[]> = {};

jest.mock('@/core/request', () => ({
  openapi: {
    getToken: (...args: any[]) => mockGetToken(...args),
  },
}));

jest.mock('@/core/apis', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      info: {
        getUserRole: (...args: any[]) => mockGetUserRole(...args),
      },
    }),
  },
}));

jest.mock('@/utils/token', () => ({
  tokenItemToITokenItem: (item: any, owner_addr: string) => ({
    ...item,
    owner_addr,
  }),
}));

jest.mock('@/store/tokens', () => {
  const React = require('react');
  const buildTokenEntityId = (token: {
    owner_addr: string;
    chain: string;
    id: string;
  }) =>
    `${token.owner_addr.toLowerCase()}:${token.chain.toLowerCase()}:${token.id.toLowerCase()}`;
  return {
    __esModule: true,
    default: {
      getState: () => ({
        tokenListMap: {},
        getTokenList: (...args: any[]) => mockGetTokenList(...args),
      }),
    },
    buildTokenEntityId,
    EMPTY_TOKEN_ENTITY_IDS: [],
    useTokenIndexStore: Object.assign(
      (selector: (state: any) => any) =>
        selector({ addressTokenIds: mockAddressTokenIds }),
      {
        getState: () => ({
          syncFromTokenListMap: (...args: any[]) =>
            mockSyncFromTokenListMap(...args),
        }),
      },
    ),
    tokenEntityResourceStore: {
      getState: () => mockResourceState,
      getValue: (id: string) => mockResourceState.valueMap[id],
      upsertTokens: (...args: any[]) => mockUpsertTokens(...args),
      useStore: (selector: (state: any) => any) => {
        const [, forceUpdate] = React.useReducer((c: number) => c + 1, 0);
        React.useEffect(() => {
          mockListeners.add(forceUpdate);
          return () => {
            mockListeners.delete(forceUpdate);
          };
        }, []);
        return selector(mockResourceState);
      },
    },
  };
});

describe('usePerpsWalletDepositTokens', () => {
  const addr = '0xAbCd000000000000000000000000000000000001';
  const normalizedAddr = addr.toLowerCase();
  const arbUsdcId = `${normalizedAddr}:${ARB_USDC_TOKEN_SERVER_CHAIN}:${ARB_USDC_TOKEN_ID.toLowerCase()}`;

  beforeEach(() => {
    jest.clearAllMocks();
    mockResourceState.valueMap = {};
    mockResourceState.metaMap = {};
    Object.keys(mockAddressTokenIds).forEach(
      key => delete mockAddressTokenIds[key],
    );
    mockGetUserRole.mockResolvedValue({ role: 'user' });
  });

  it('stores fetched direct USDC under the account address and reflects live store zeroing without reinserting stale data', async () => {
    mockGetToken.mockImplementation(
      async (_address: string, chain: string, id: string) => {
        if (chain === ARB_USDC_TOKEN_SERVER_CHAIN) {
          return {
            chain,
            id,
            symbol: 'USDC',
            amount: 25,
            price: 1,
            decimals: 6,
            is_core: true,
          };
        }
        return null;
      },
    );

    const { result } = renderHook(() =>
      usePerpsWalletDepositTokens({
        account: { address: addr, type: 'HD Key Tree' } as any,
        enabled: true,
        perpsBalance: 0,
      }),
    );

    await waitFor(() => {
      expect(result.current.walletTokenRows).toHaveLength(1);
    });
    expect(result.current.walletTokenRows[0].tokenId).toBe(arbUsdcId);
    expect(result.current.walletTokenRows[0].usdValue).toBe(25);

    // Simulate a live transfer draining Arb USDC to 0 while the sheet stays open.
    act(() => {
      mockUpsertTokens([
        {
          owner_addr: normalizedAddr,
          chain: ARB_USDC_TOKEN_SERVER_CHAIN,
          id: ARB_USDC_TOKEN_ID,
          symbol: 'USDC',
          amount: 0,
          price: 1,
          decimals: 6,
          is_core: true,
        },
      ]);
    });

    await waitFor(() => {
      expect(result.current.walletTokenRows).toHaveLength(0);
    });
  });

  it('does not overwrite a newer store balance with a slower in-flight direct USDC response', async () => {
    let resolveArb!: (val: any) => void;
    mockGetToken.mockImplementation((_address: string, chain: string) => {
      if (chain === ARB_USDC_TOKEN_SERVER_CHAIN) {
        return new Promise(resolve => {
          resolveArb = resolve;
        });
      }
      return Promise.resolve(null);
    });

    const { result } = renderHook(() =>
      usePerpsWalletDepositTokens({
        account: { address: addr, type: 'HD Key Tree' } as any,
        enabled: true,
        perpsBalance: 0,
      }),
    );

    // A newer live balance arrives while the initial getToken call is still in flight.
    act(() => {
      mockResourceState.valueMap[arbUsdcId] = {
        owner_addr: normalizedAddr,
        chain: ARB_USDC_TOKEN_SERVER_CHAIN,
        id: ARB_USDC_TOKEN_ID,
        symbol: 'USDC',
        amount: 80,
        price: 1,
        decimals: 6,
        is_core: true,
      };
      mockResourceState.metaMap[arbUsdcId] = {
        version: 2,
      };
      notifyResourceListeners();
    });

    await act(async () => {
      resolveArb({
        chain: ARB_USDC_TOKEN_SERVER_CHAIN,
        id: ARB_USDC_TOKEN_ID,
        symbol: 'USDC',
        amount: 10,
        price: 1,
        decimals: 6,
        is_core: true,
      });
    });

    expect(result.current.walletTokenRows).toHaveLength(1);
    expect(result.current.walletTokenRows[0].usdValue).toBe(80);
    expect(mockUpsertTokens).not.toHaveBeenCalled();
  });
});

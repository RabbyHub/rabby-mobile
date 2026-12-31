import { act, renderHook } from '@testing-library/react-native';

const mockJotaiStoreGet = jest.fn();

const mockEthChain = {
  id: 1,
  enum: 'ETH',
  serverId: 'eth',
  hex: '0x1',
  network: '1',
  name: 'Ethereum',
};

const mockCustomChain = {
  id: 99999,
  enum: 'CUSTOM_99999',
  serverId: 'custom_99999',
  hex: '0x1869f',
  network: '99999',
  name: 'Custom Net',
  isTestnet: true,
};

const mockShadowEthTestnet = {
  id: 1,
  enum: 'ETH',
  serverId: 'eth',
  hex: '0x1',
  network: '1',
  name: 'Shadow Testnet ETH',
  isTestnet: true,
};

jest.mock('@/constant/chains', () => ({
  getChainList: (tab: 'mainnet' | 'testnet') =>
    tab === 'mainnet'
      ? [mockEthChain]
      : [mockShadowEthTestnet, mockCustomChain],
}));

jest.mock('@/core/utils/reexports', () => {
  const { create } = require('zustand');
  return {
    zCreate: create,
    jotaiStore: {
      get: (...args: unknown[]) => mockJotaiStoreGet(...args),
    },
  };
});

jest.mock('@/utils/events', () => ({
  EVENT_UPDATE_CHAIN_LIST: 'EVENT_UPDATE_CHAIN_LIST',
  eventBus: { on: jest.fn() },
}));

import { getChainListFromAtom, useFindChain } from './useFindChain';
import { findChainInListState, setChainList } from './useChainList';

describe('useFindChain', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setChainList({
      mainnetList: [mockEthChain] as any,
      testnetList: [mockShadowEthTestnet, mockCustomChain] as any,
    });
  });

  it('reads the atom snapshot through jotaiStore', () => {
    mockJotaiStoreGet.mockReturnValue({
      mainnetList: [mockEthChain],
      testnetList: [mockCustomChain],
    });

    expect(getChainListFromAtom()).toEqual({
      mainnetList: [mockEthChain],
      testnetList: [mockCustomChain],
    });
    expect(mockJotaiStoreGet).toHaveBeenCalledTimes(1);
  });

  it('matches single-field queries via O(1) index with mainnet priority and CUSTOM_ prefix', () => {
    const state = {
      mainnetList: [mockEthChain] as any,
      testnetList: [mockShadowEthTestnet, mockCustomChain] as any,
    };

    expect(findChainInListState(state, { serverId: 'eth' })).toBe(mockEthChain);
    expect(findChainInListState(state, { enum: 'ETH' })).toBe(mockEthChain);
    expect(findChainInListState(state, { id: 1 })).toBe(mockEthChain);
    expect(findChainInListState(state, { hex: '0x1' })).toBe(mockEthChain);
    expect(findChainInListState(state, { networkId: '1' })).toBe(mockEthChain);
    expect(findChainInListState(state, { enum: 'CUSTOM_99999' })).toBe(
      mockCustomChain,
    );
    expect(
      findChainInListState(state, { serverId: 'missing' }),
    ).toBeUndefined();
    expect(findChainInListState(state, {})).toBeUndefined();
  });

  it('does not false-match undefined fields in multi-field lookup', () => {
    const incompleteCustomChain = {
      id: 77777,
      enum: 'CUSTOM_77777',
      serverId: 'custom_77777',
      hex: undefined,
      network: undefined,
      name: 'Incomplete Custom',
      isTestnet: true,
    };
    const state = {
      mainnetList: [incompleteCustomChain, mockEthChain] as any,
      testnetList: [] as any,
    };

    // 传入 enum + id（hex/network 为 undefined），不得因 undefined === undefined 误命中自定义链
    expect(findChainInListState(state, { enum: 'ETH', id: 1 })).toBe(
      mockEthChain,
    );
    expect(
      findChainInListState(state, { enum: 'MISSING', id: 88888 }),
    ).toBeUndefined();
  });

  it('does not rerender when unrelated chains are added to chainListStore', () => {
    let renderCount = 0;
    const { result } = renderHook(() => {
      renderCount += 1;
      return useFindChain({ serverId: 'eth' });
    });

    expect(result.current).toBe(mockEthChain);
    expect(renderCount).toBe(1);

    act(() => {
      setChainList(prev => ({
        ...prev,
        testnetList: [
          ...prev.testnetList,
          {
            id: 421614,
            enum: 'ARB_SEPOLIA',
            serverId: 'arb_sepolia',
            hex: '0x66eee',
            network: '421614',
            name: 'Arbitrum Sepolia',
            isTestnet: true,
          } as any,
        ],
      }));
    });

    expect(result.current).toBe(mockEthChain);
    expect(renderCount).toBe(1);
  });
});

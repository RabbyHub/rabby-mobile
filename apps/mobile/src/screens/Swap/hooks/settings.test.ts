import React from 'react';
import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { Provider } from 'jotai';

const mockGetSupportedDEXList = jest.fn();
const mockGetSwapViewList = jest.fn(async () => ({}));
const mockGetSwapSortIncludeGasFee = jest.fn(async () => true);
let mockOpenApiHost = 'https://app-api.rabby.io';

jest.mock('@/constant/swap', () => ({
  DEX: {
    '0x': { id: '0x', name: '0x' },
    '1inch': { id: '1inch', name: '1inch' },
    ParaSwap: { id: 'ParaSwap', name: 'ParaSwap' },
  },
}));

jest.mock('@/core/request', () => ({
  openapi: {
    getHost: () => mockOpenApiHost,
    getSupportedDEXList: (...args: unknown[]) =>
      mockGetSupportedDEXList(...args),
  },
}));

jest.mock('@/core/serviceApi/swap', () => ({
  swapServiceApi: {
    getSwapViewList: () => mockGetSwapViewList(),
    getSwapSortIncludeGasFee: () => mockGetSwapSortIncludeGasFee(),
    setSwapSortIncludeGasFee: jest.fn(async () => undefined),
  },
}));

import {
  prepareSwapSettingsFromService,
  resetSwapSettingsPreparedForTest,
  resetSwapSupportedDexListCacheForTest,
  useSwapSettings,
  useSwapSupportedDexList,
} from './settings';

describe('Swap settings & supported DEX list cache', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    mockOpenApiHost = 'https://app-api.rabby.io';
    resetSwapSupportedDexListCacheForTest();
    resetSwapSettingsPreparedForTest();
    mockGetSupportedDEXList.mockReset();
    mockGetSwapViewList.mockClear();
    mockGetSwapSortIncludeGasFee.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('caches non-empty supported DEX list by host & 5m TTL and skips empty/error caches', async () => {
    mockGetSupportedDEXList
      .mockResolvedValueOnce({ dex_list: [] })
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ dex_list: ['0x', 'unknown_dex', '1inch'] })
      .mockResolvedValueOnce({ dex_list: ['ParaSwap'] })
      .mockResolvedValueOnce({ dex_list: ['0x'] });

    function Consumer() {
      const [list] = useSwapSupportedDexList();
      return React.createElement(Text, { testID: 'dexes' }, list.join(','));
    }

    // Empty response is not cached -> next mount retries
    const first = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockGetSupportedDEXList).toHaveBeenCalledTimes(1);
    first.unmount();

    // Error is not cached -> next mount retries
    const second = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockGetSupportedDEXList).toHaveBeenCalledTimes(2);
    second.unmount();

    // Non-empty valid list is cached within TTL
    const third = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(third.getByTestId('dexes').props.children).toBe('0x,1inch');
    expect(mockGetSupportedDEXList).toHaveBeenCalledTimes(3);
    third.unmount();

    const fourth = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(fourth.getByTestId('dexes').props.children).toBe('0x,1inch');
    expect(mockGetSupportedDEXList).toHaveBeenCalledTimes(3);
    fourth.unmount();

    // Host change misses old host cache
    mockOpenApiHost = 'https://custom-api.example.com';
    const fifth = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fifth.getByTestId('dexes').props.children).toBe('ParaSwap');
    expect(mockGetSupportedDEXList).toHaveBeenCalledTimes(4);
    fifth.unmount();

    // TTL expiration (5m) refreshes
    jest.advanceTimersByTime(5 * 60 * 1000 + 1);
    const sixth = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sixth.getByTestId('dexes').props.children).toBe('0x');
    expect(mockGetSupportedDEXList).toHaveBeenCalledTimes(5);
  });

  it('skips async getSettings() on mount after prepareSwapSettingsFromService', async () => {
    prepareSwapSettingsFromService({
      getSwapViewList: () => ({ '0x': false }),
      getSwapSortIncludeGasFee: () => false,
    } as any);

    function SettingsConsumer() {
      const settings = useSwapSettings();
      return React.createElement(
        Text,
        { testID: 'sort-gas' },
        String(settings.sortIncludeGasFee),
      );
    }

    const view = render(React.createElement(SettingsConsumer));
    await act(async () => {
      await Promise.resolve();
    });

    expect(view.getByTestId('sort-gas').props.children).toBe('false');
    expect(mockGetSwapViewList).not.toHaveBeenCalled();
    expect(mockGetSwapSortIncludeGasFee).not.toHaveBeenCalled();
  });
});

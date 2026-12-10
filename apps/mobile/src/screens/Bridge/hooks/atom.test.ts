import React from 'react';
import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { Provider } from 'jotai';

const mockGetBridgeAggregatorList = jest.fn();
let mockOpenApiHost = 'https://app-api.rabby.io';

jest.mock('@/utils/chain', () => ({
  ensureChainListValid: (chains: unknown[]) => chains,
}));
jest.mock('@rabby-wallet/rabby-bridge', () => ({
  ALL_SUPPORTED_BRIDGE_CHAINS: ['ETH'],
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getHost: () => mockOpenApiHost,
    getBridgeAggregatorList: (...args: unknown[]) =>
      mockGetBridgeAggregatorList(...args),
  },
}));

import { resetBridgeAggregatorsCacheForTest, useAggregatorsList } from './atom';

describe('Bridge aggregatorsListAtom cache', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    mockOpenApiHost = 'https://app-api.rabby.io';
    resetBridgeAggregatorsCacheForTest();
    mockGetBridgeAggregatorList.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('caches non-empty aggregator list across remounts without console.log noise', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const mockAggregators = [{ id: 'lifi', name: 'LI.FI', logo_url: '' }];
    mockGetBridgeAggregatorList.mockResolvedValue(mockAggregators);

    try {
      function Consumer() {
        const list = useAggregatorsList();
        return React.createElement(Text, { testID: 'count' }, list.length);
      }

      const first = render(
        React.createElement(Provider, null, React.createElement(Consumer)),
      );

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(first.getByTestId('count').props.children).toBe(1);
      expect(mockGetBridgeAggregatorList).toHaveBeenCalledTimes(1);
      expect(logSpy).not.toHaveBeenCalled();

      first.unmount();

      const second = render(
        React.createElement(Provider, null, React.createElement(Consumer)),
      );

      await act(async () => {
        await Promise.resolve();
      });

      expect(second.getByTestId('count').props.children).toBe(1);
      expect(mockGetBridgeAggregatorList).toHaveBeenCalledTimes(1);
    } finally {
      logSpy.mockRestore();
    }
  });

  it('does not cache empty aggregator responses so the next mount can retry', async () => {
    const mockAggregators = [{ id: 'socket', name: 'Socket', logo_url: '' }];
    mockGetBridgeAggregatorList
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(mockAggregators);

    function Consumer() {
      const list = useAggregatorsList();
      return React.createElement(Text, { testID: 'count' }, list.length);
    }

    const first = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(first.getByTestId('count').props.children).toBe(0);
    first.unmount();

    const second = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockGetBridgeAggregatorList).toHaveBeenCalledTimes(2);
    expect(second.getByTestId('count').props.children).toBe(1);
  });

  it('invalidates cache when openapi host changes or 5m TTL expires', async () => {
    mockGetBridgeAggregatorList
      .mockResolvedValueOnce([{ id: 'lifi', name: 'LI.FI', logo_url: '' }])
      .mockResolvedValueOnce([
        { id: 'rango', name: 'Rango', logo_url: '' },
        { id: 'socket', name: 'Socket', logo_url: '' },
      ])
      .mockResolvedValueOnce([
        { id: 'across', name: 'Across', logo_url: '' },
        { id: 'debridge', name: 'deBridge', logo_url: '' },
        { id: 'lifi', name: 'LI.FI', logo_url: '' },
      ]);

    function Consumer() {
      const list = useAggregatorsList();
      return React.createElement(Text, { testID: 'count' }, list.length);
    }

    const first = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(first.getByTestId('count').props.children).toBe(1);
    first.unmount();

    mockOpenApiHost = 'https://beta-api.rabby.io';
    const hostSwitched = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockGetBridgeAggregatorList).toHaveBeenCalledTimes(2);
    expect(hostSwitched.getByTestId('count').props.children).toBe(2);
    hostSwitched.unmount();

    jest.advanceTimersByTime(5 * 60 * 1000);
    const expired = render(
      React.createElement(Provider, null, React.createElement(Consumer)),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockGetBridgeAggregatorList).toHaveBeenCalledTimes(3);
    expect(expired.getByTestId('count').props.children).toBe(3);
  });
});

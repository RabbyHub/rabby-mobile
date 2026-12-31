import React from 'react';
import { renderHook } from '@testing-library/react-native';

import {
  HistoryLayerNavigationContext,
  useAssetPageNavigation,
  type HistoryLayerNavigation,
  type HistoryLayerParamList,
} from './historyLayerNavigation';

const mockNaviPush = jest.fn();
const mockNavigateDeprecated = jest.fn();

jest.mock('@/utils/navigation', () => ({
  naviPush: (...args: unknown[]) => mockNaviPush(...args),
  navigateDeprecated: (...args: unknown[]) => mockNavigateDeprecated(...args),
}));

const params = {
  token: { id: 'mega' },
} as HistoryLayerParamList['TokenDetail'];

beforeEach(() => jest.clearAllMocks());

it('opens asset pages on the root navigation outside the layer', () => {
  const { result } = renderHook(() => useAssetPageNavigation());

  result.current.push('TokenDetail', params);
  expect(mockNaviPush).toHaveBeenCalledWith('TokenDetail', params);

  result.current.navigate('TokenMarketInfo', params);
  expect(mockNavigateDeprecated).toHaveBeenCalledWith(
    'TokenMarketInfo',
    params,
  );
});

it('opens asset pages in the stack of the layer inside it', () => {
  const layer: HistoryLayerNavigation = {
    openDetail: jest.fn(),
    assetPages: { push: jest.fn(), navigate: jest.fn() },
    backToList: jest.fn(),
    backToPendingTx: jest.fn(),
    getCurrentRouteKey: jest.fn(),
  };
  const { result } = renderHook(() => useAssetPageNavigation(), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <HistoryLayerNavigationContext.Provider value={layer}>
        {children}
      </HistoryLayerNavigationContext.Provider>
    ),
  });

  result.current.push('TokenDetail', params);
  expect(layer.assetPages.push).toHaveBeenCalledWith('TokenDetail', params);

  result.current.navigate('TokenMarketInfo', params);
  expect(layer.assetPages.navigate).toHaveBeenCalledWith(
    'TokenMarketInfo',
    params,
  );
  expect(mockNaviPush).not.toHaveBeenCalled();
  expect(mockNavigateDeprecated).not.toHaveBeenCalled();
});

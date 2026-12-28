import React from 'react';

import type { TransactionNavigatorParamList } from '@/navigation-type';

type HistoryDetailRouteName =
  | 'HistoryDetail'
  | 'HistoryLocalDetail'
  | 'BridgeDetail';

/**
 * Set only while the history screens are shown in the layer above the dapp
 * browser. The layer owns its own small stack, so opening a detail or leaving
 * it must stay inside that stack: the root stack is covered by the browser.
 */
export type HistoryLayerNavigation = {
  openDetail: <Name extends HistoryDetailRouteName>(
    name: Name,
    params: TransactionNavigatorParamList[Name],
  ) => void;
  /** Where the history screens would otherwise reset the app to Home. */
  backToList: () => void;
};

export const HistoryLayerNavigationContext =
  React.createContext<HistoryLayerNavigation | null>(null);

/** `null` everywhere except inside the browser's history layer. */
export function useHistoryLayerNavigation() {
  return React.useContext(HistoryLayerNavigationContext);
}

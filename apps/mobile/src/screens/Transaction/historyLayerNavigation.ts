import React from 'react';

import type {
  RootStackParamsList,
  TransactionNavigatorParamList,
} from '@/navigation-type';
import { navigateDeprecated, naviPush } from '@/utils/navigation';
import type { PendingTxTarget } from '@/utils/pendingTxQueue';

/** Asset pages that history details, and these pages themselves, link to. */
type AssetPageParamList = Pick<
  RootStackParamsList,
  'TokenDetail' | 'TokenMarketInfo' | 'NftDetail'
>;

type HistoryDetailParamList = Pick<
  TransactionNavigatorParamList,
  'HistoryDetail' | 'HistoryLocalDetail' | 'BridgeDetail'
>;

/** Every page of the layer's own stack. */
export type HistoryLayerParamList = Pick<
  TransactionNavigatorParamList,
  'History'
> &
  HistoryDetailParamList &
  AssetPageParamList & {
    /** Nothing of its own: the page of the dapp shows through it. */
    DappPage: undefined;
  };

type OpenPage<ParamList> = <Name extends keyof ParamList>(
  name: Name,
  params: ParamList[Name],
) => void;

type AssetPageNavigation = {
  push: OpenPage<AssetPageParamList>;
  /** Goes back to the page when it is already open, as `navigateDeprecated`. */
  navigate: OpenPage<AssetPageParamList>;
};

/**
 * Set only while the history screens are shown in the layer above the dapp
 * browser. The layer owns its own small stack, so opening a page or leaving it
 * must stay inside that stack: the root stack is covered by the browser.
 */
export type HistoryLayerNavigation = {
  openDetail: OpenPage<HistoryDetailParamList>;
  assetPages: AssetPageNavigation;
  /** Where the history screens would otherwise reset the app to Home. */
  backToList: () => void;
  /** The root navigation does not know which page of the layer is shown. */
  getCurrentPageKey: () => string | undefined;
  /** Back to the list, which then scrolls to this tx and highlights it. */
  locatePendingTx: (target: PendingTxTarget) => void;
};

export const HistoryLayerNavigationContext =
  React.createContext<HistoryLayerNavigation | null>(null);

/** `null` everywhere except inside the browser's history layer. */
export function useHistoryLayerNavigation() {
  return React.useContext(HistoryLayerNavigationContext);
}

const rootAssetPageNavigation: AssetPageNavigation = {
  // Its parameters are a conditional type, which TypeScript cannot match here.
  push: naviPush as OpenPage<AssetPageParamList>,
  navigate: navigateDeprecated,
};

/**
 * Opens a token, market or NFT page on top of the current page: in the root
 * stack, or in the layer's stack so that going back returns to the transaction
 * and not to whatever the browser covers.
 */
export function useAssetPageNavigation(): AssetPageNavigation {
  return useHistoryLayerNavigation()?.assetPages ?? rootAssetPageNavigation;
}

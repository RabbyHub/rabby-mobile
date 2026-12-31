import React from 'react';
import {
  StackActions,
  useNavigationContainerRef,
} from '@react-navigation/native';
import type { InitialState } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { EVENTS } from '@/utils/events';
import type { HistoryLayerParamList } from '@/screens/Transaction/historyLayerNavigation';
import {
  BrowserHistoryNavigator,
  type BrowserHistoryNavigationRef,
} from './BrowserHistoryNavigator';

// Component contract: real React Navigation state and the real layer context. The
// history and asset screens, their headers and the theme are test doubles.
const mockEmit = jest.fn();
const mockRootNavigation = jest.fn();
let mockListParams: unknown;
let mockIsIOS = true;

jest.mock('@/perfs/loadables/navigatorScreens', () => {
  const RN = require('react-native');
  const { useRoute } = require('@react-navigation/native');
  const {
    useAssetPageNavigation,
    useHistoryLayerNavigation,
  } = require('@/screens/Transaction/historyLayerNavigation');
  return {
    HistoryScreen: () => {
      const layer = useHistoryLayerNavigation();
      mockListParams = useRoute().params;
      return (
        <RN.Text
          onPress={() => layer.openDetail('HistoryDetail', { title: 'Swap' })}>
          list
        </RN.Text>
      );
    },
    HistoryDetailScreen: () => {
      const layer = useHistoryLayerNavigation();
      const assetPages = useAssetPageNavigation();
      return (
        <>
          <RN.Text onPress={() => layer.backToList()}>detail</RN.Text>
          <RN.Text
            onPress={() =>
              layer.backToPendingTx({ address: '0xa', chainId: 1, nonce: 5 })
            }>
            view the first tx
          </RN.Text>
          <RN.Text
            onPress={() =>
              assetPages.push('TokenDetail', { token: { id: 'mega' } })
            }>
            open token
          </RN.Text>
          <RN.Text
            onPress={() =>
              assetPages.push('NftDetail', { token: { id: 'nft' } })
            }>
            open nft
          </RN.Text>
        </>
      );
    },
    HistoryLocalDetailScreen: () => null,
    BridgeDetailScreen: () => null,
  };
});
// The token page and its market page link to each other, as the real ones do.
jest.mock('@/perfs/loadables/screens', () => {
  const RN = require('react-native');
  const { useRoute } = require('@react-navigation/native');
  const {
    useAssetPageNavigation,
  } = require('@/screens/Transaction/historyLayerNavigation');
  const linkTo = (label: string, target: string) => () => {
    const assetPages = useAssetPageNavigation();
    const { params } = useRoute();
    return (
      <RN.Text onPress={() => assetPages.navigate(target, params)}>
        {label}
      </RN.Text>
    );
  };
  return {
    TokenDetailScreen: linkTo('token page', 'TokenMarketInfo'),
    TokenMarketInfoScreen: linkTo('market page', 'TokenDetail'),
    NFTDetailScreen: () => <RN.Text>nft page</RN.Text>,
  };
});
jest.mock('@/utils/navigation', () => ({
  naviPush: (...args: unknown[]) => mockRootNavigation(...args),
  navigateDeprecated: (...args: unknown[]) => mockRootNavigation(...args),
}));
// The real stack router behind a view that shows the focused screen: the native
// stack view does not render under Jest.
jest.mock('@/utils/CustomNativeStackNavigator', () => {
  const nav = require('@react-navigation/native');
  const Stack = (props: object) => {
    const { state, descriptors, NavigationContent } = nav.useNavigationBuilder(
      nav.StackRouter,
      props,
    );
    const {
      route,
      navigation,
      options,
      render: renderScreen,
    } = descriptors[state.routes[state.index].key];
    return (
      <NavigationContent>
        {options.header?.({ route, navigation, options })}
        {renderScreen()}
      </NavigationContent>
    );
  };
  return {
    createCustomNativeStackNavigator: nav.createNavigatorFactory(Stack),
  };
});
jest.mock('@/hooks/navigation', () => ({
  useStackScreenConfig: () => ({
    mergeScreenOptions: (options: object) => options,
  }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: {}, isLight: true }),
}));
jest.mock('@/constant/layout', () => ({
  RootNames: {
    History: 'History',
    HistoryDetail: 'HistoryDetail',
    HistoryLocalDetail: 'HistoryLocalDetail',
    BridgeDetail: 'BridgeDetail',
    TokenDetail: 'TokenDetail',
    TokenMarketInfo: 'TokenMarketInfo',
    NftDetail: 'NftDetail',
  },
  makeTxPageBackgroundColors: () => '#fff',
}));
jest.mock('@/core/native/utils', () => ({
  get IS_IOS() {
    return mockIsIOS;
  },
}));
jest.mock('@/utils/events', () => ({
  EVENTS: { RELOAD_TX: 'RELOAD_TX' },
  eventBus: { emit: (...args: unknown[]) => mockEmit(...args) },
}));
jest.mock('@/components/AppStackHeader', () => ({
  renderAppStackHeader:
    (getProps: () => { leftSlot?: React.ReactNode }) => () =>
      getProps().leftSlot ?? null,
}));
jest.mock('./BrowserHistoryCloseButton', () => {
  const RN = require('react-native');
  return {
    BrowserHistoryCloseButton: ({ onPress }: { onPress: () => void }) => (
      <RN.Text onPress={onPress}>close</RN.Text>
    ),
  };
});
jest.mock('./BrowserHistoryNotConnected', () => {
  const RN = require('react-native');
  return {
    BrowserHistoryNotConnected: ({ onClose }: { onClose: () => void }) => (
      <RN.Text onPress={onClose}>connect a wallet</RN.Text>
    ),
  };
});
jest.mock('@/screens/Transaction/components/HistoryDetailHeader', () => {
  const RN = require('react-native');
  return {
    HistoryDetailHeader: (props: { title: string; onBack: () => void }) => (
      <RN.Text onPress={props.onBack}>{`back from ${props.title}`}</RN.Text>
    ),
  };
});
jest.mock('@/screens/TokenDetail/components/HeaderArea', () => {
  const RN = require('react-native');
  return {
    TokenDetailHeader: (props: { onBack: () => void }) => (
      <RN.Text onPress={props.onBack}>back from token</RN.Text>
    ),
  };
});
jest.mock('@/screens/NftDetail/NftDetailHeader', () => {
  const RN = require('react-native');
  return {
    NftDetailHeader: (props: { onBack: () => void }) => (
      <RN.Text onPress={props.onBack}>back from nft</RN.Text>
    ),
  };
});
jest.mock('@/components/AccountSwitcher/OnScreenHeader', () => ({
  ScreenHeaderAccountTitle: () => null,
}));
jest.mock('@/screens/Bridge/BridgeDetailHeaderNode', () => ({
  BridgeDetailHeaderNode: () => null,
}));
jest.mock('@/screens/Transaction/components/HistoryFilterMenu', () => ({
  HistoryFilterMenu: () => null,
}));

const account = {
  address: '0xA',
  type: 'Simple Key Pair',
  brandName: 'Key',
} as React.ComponentProps<typeof BrowserHistoryNavigator>['account'];
const onClose = jest.fn();
const onReady = jest.fn();
const onSwipedBack = jest.fn();
let layerNavigation: BrowserHistoryNavigationRef;

function Layer({
  initialState,
  isConnected = true,
}: {
  initialState?: InitialState;
  isConnected?: boolean;
}) {
  const navigationRef = useNavigationContainerRef<HistoryLayerParamList>();
  layerNavigation = navigationRef;
  return (
    <BrowserHistoryNavigator
      account={isConnected ? account : null}
      navigationRef={navigationRef}
      initialState={initialState}
      onReady={onReady}
      onClose={onClose}
      onSwipedBack={onSwipedBack}
    />
  );
}

const press = (label: string) =>
  act(async () => fireEvent.press(screen.getByText(label)));
/** What the native stack reports once a back swipe has removed the page. */
const swipeBack = () =>
  act(async () => layerNavigation.dispatch(StackActions.pop()));

beforeEach(() => {
  jest.clearAllMocks();
  mockIsIOS = true;
});

it('opens the list for the given account and closes from its header', () => {
  render(<Layer />);

  expect(mockListParams).toMatchObject({
    isForMultipleAddress: false,
    fixedAccount: account,
  });
  fireEvent.press(screen.getByText('close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('opens a detail inside the layer and goes back to the list', async () => {
  render(<Layer />);
  await act(async () => fireEvent.press(screen.getByText('list')));
  expect(screen.getByText('detail')).toBeTruthy();

  await act(async () => fireEvent.press(screen.getByText('back from Swap')));
  expect(screen.queryByText('detail')).toBeNull();
  expect(screen.getByText('list')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

it.each([
  { page: 'list', isConnected: true },
  { page: 'connect a wallet', isConnected: false },
])('uncovers the dapp page when "$page" is swiped back', async props => {
  render(<Layer isConnected={props.isConnected} />);
  expect(screen.getByText(props.page)).toBeTruthy();
  expect(onReady).toHaveBeenCalledTimes(1);
  expect(onSwipedBack).not.toHaveBeenCalled();

  await swipeBack();
  expect(screen.queryByText(props.page)).toBeNull();
  expect(onSwipedBack).toHaveBeenCalledTimes(1);
  // Closing slides the list down, and it has already left to the side.
  expect(onClose).not.toHaveBeenCalled();
});

it('swipes back page by page before it uncovers the dapp page', async () => {
  render(<Layer />);
  await press('list');
  await press('open token');

  await swipeBack();
  expect(screen.getByText('detail')).toBeTruthy();
  await swipeBack();
  expect(screen.getByText('list')).toBeTruthy();
  expect(onSwipedBack).not.toHaveBeenCalled();
});

it('has nothing below the list on Android, whose back key closes the layer', async () => {
  mockIsIOS = false;
  render(<Layer />);
  expect(screen.getByText('list')).toBeTruthy();
  expect(layerNavigation.canGoBack()).toBe(false);

  await press('list');
  expect(layerNavigation.canGoBack()).toBe(true);
});

it('guides to connect and closes from there without a wallet', () => {
  render(<Layer isConnected={false} />);

  expect(screen.queryByText('list')).toBeNull();
  fireEvent.press(screen.getByText('connect a wallet'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('starts on the pages it was left on, with the way back intact', async () => {
  render(
    <Layer
      initialState={{
        index: 3,
        routes: [
          { name: 'DappPage' },
          { name: 'History' },
          { name: 'HistoryDetail', params: { title: 'Swap' } },
          { name: 'TokenDetail', params: { token: { id: 'mega' } } },
        ],
      }}
    />,
  );
  expect(screen.getByText('token page')).toBeTruthy();

  await press('back from token');
  expect(screen.getByText('detail')).toBeTruthy();
  await press('back from Swap');
  expect(screen.getByText('list')).toBeTruthy();
});

it.each([true, false])(
  'returns to a refreshed list after an action finishes a detail (iOS: %s)',
  async isIOS => {
    mockIsIOS = isIOS;
    render(<Layer />);
    await act(async () => fireEvent.press(screen.getByText('list')));
    await act(async () => fireEvent.press(screen.getByText('detail')));

    expect(screen.queryByText('detail')).toBeNull();
    expect(screen.getByText('list')).toBeTruthy();
    expect(onSwipedBack).not.toHaveBeenCalled();
    expect(mockEmit).toHaveBeenCalledWith(EVENTS.RELOAD_TX, {
      addressList: ['0xA'],
    });
  },
);

it.each([true, false])(
  'hands the first pending tx to the list below a detail (iOS: %s)',
  async isIOS => {
    mockIsIOS = isIOS;
    render(<Layer />);
    await press('list');
    await press('view the first tx');

    expect(screen.queryByText('detail')).toBeNull();
    expect(screen.getByText('list')).toBeTruthy();
    expect(mockListParams).toEqual({
      isForMultipleAddress: false,
      fixedAccount: account,
      locatePendingTx: { address: '0xa', chainId: 1, nonce: 5 },
    });
    expect(onSwipedBack).not.toHaveBeenCalled();
    expect(mockRootNavigation).not.toHaveBeenCalled();
  },
);

it.each([
  { link: 'open token', page: 'token page', back: 'back from token' },
  { link: 'open nft', page: 'nft page', back: 'back from nft' },
])(
  'goes back from the $page to the transaction it was opened from',
  async ({ link, page, back }) => {
    render(<Layer />);
    await press('list');
    await press(link);
    expect(screen.getByText(page)).toBeTruthy();

    await press(back);
    expect(screen.getByText('detail')).toBeTruthy();
    await press('back from Swap');
    expect(screen.getByText('list')).toBeTruthy();
    // The root navigation is behind the browser, which closes when it moves.
    expect(mockRootNavigation).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  },
);

it('returns to the open token page from its market page', async () => {
  render(<Layer />);
  await press('list');
  await press('open token');
  await press('token page');
  await press('market page');
  expect(screen.getByText('token page')).toBeTruthy();

  // Not stacked a second time: one step back is the transaction again.
  await press('back from token');
  expect(screen.getByText('detail')).toBeTruthy();
});

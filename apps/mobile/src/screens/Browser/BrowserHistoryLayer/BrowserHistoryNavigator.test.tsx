import React from 'react';
import { useNavigationContainerRef } from '@react-navigation/native';
import type { InitialState } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { EVENTS } from '@/utils/events';
import type { HistoryLayerParamList } from '@/screens/Transaction/historyLayerNavigation';
import { BrowserHistoryNavigator } from './BrowserHistoryNavigator';

// Component contract: real React Navigation state and the real layer context. The
// history and asset screens, their headers and the theme are test doubles.
const mockEmit = jest.fn();
const mockRootNavigation = jest.fn();
let mockListParams: unknown;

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

function Layer({ initialState }: { initialState?: InitialState }) {
  const navigationRef = useNavigationContainerRef<HistoryLayerParamList>();
  return (
    <BrowserHistoryNavigator
      account={account}
      navigationRef={navigationRef}
      initialState={initialState}
      onClose={onClose}
    />
  );
}

const press = (label: string) =>
  act(async () => fireEvent.press(screen.getByText(label)));

beforeEach(() => jest.clearAllMocks());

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

it('starts on the pages it was left on, with the way back intact', async () => {
  render(
    <Layer
      initialState={{
        index: 2,
        routes: [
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

it('returns to a refreshed list after an action finishes a detail', async () => {
  render(<Layer />);
  await act(async () => fireEvent.press(screen.getByText('list')));
  await act(async () => fireEvent.press(screen.getByText('detail')));

  expect(screen.queryByText('detail')).toBeNull();
  expect(mockEmit).toHaveBeenCalledWith(EVENTS.RELOAD_TX, {
    addressList: ['0xA'],
  });
});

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

import React from 'react';
import { useNavigationContainerRef } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { EVENTS } from '@/utils/events';
import {
  BrowserHistoryNavigator,
  type BrowserHistoryParamList,
} from './BrowserHistoryNavigator';

// Component contract: real React Navigation state and the real layer context. The
// history screens, their headers and the theme are test doubles.
const mockEmit = jest.fn();
let mockListParams: unknown;

jest.mock('@/perfs/loadables/navigatorScreens', () => {
  const RN = require('react-native');
  const { useRoute } = require('@react-navigation/native');
  const {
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
      return <RN.Text onPress={() => layer.backToList()}>detail</RN.Text>;
    },
    HistoryLocalDetailScreen: () => null,
    BridgeDetailScreen: () => null,
  };
});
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

function Layer() {
  const navigationRef = useNavigationContainerRef<BrowserHistoryParamList>();
  return (
    <BrowserHistoryNavigator
      account={account}
      navigationRef={navigationRef}
      onClose={onClose}
    />
  );
}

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

it('returns to a refreshed list after an action finishes a detail', async () => {
  render(<Layer />);
  await act(async () => fireEvent.press(screen.getByText('list')));
  await act(async () => fireEvent.press(screen.getByText('detail')));

  expect(screen.queryByText('detail')).toBeNull();
  expect(mockEmit).toHaveBeenCalledWith(EVENTS.RELOAD_TX, {
    addressList: ['0xA'],
  });
});

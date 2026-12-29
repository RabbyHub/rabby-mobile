import React from 'react';
import {
  createNavigatorFactory,
  NavigationContainer,
  StackActions,
  StackRouter,
  useNavigationBuilder,
} from '@react-navigation/native';
import type { NavigatorTypeBagBase } from '@react-navigation/native';
import { act, render, renderHook } from '@testing-library/react-native';

import { RootNames } from '@/constant/layout';
import {
  browserApis,
  getBrowserStateSnapshot,
  hydrateBrowserTabs,
  resetTabsStore,
  setBrowserState,
  type BrowserHistoryPages,
} from '@/hooks/browser/useBrowser';
import { navigationRef } from '@/utils/navigation';
import {
  getCoveredRootPageKey,
  reopenHistoryLayerOnReturn,
} from './returnToHistoryLayer';
import { AT_ONCE, useShowAtOnceOnReturn } from './useShowAtOnceOnReturn';

// The real browser state and root navigation, on a root stack without screens.
const pages: BrowserHistoryPages = {
  accountKey: '0xa',
  state: { index: 1, routes: [{ name: 'History' }, { name: 'TokenDetail' }] },
};
const hidden = {
  isShowBrowser: false,
  isShowSearch: false,
  isShowManage: false,
  isShowHistory: false,
};

function RootStack(props: { children: React.ReactNode }) {
  const { NavigationContent } = useNavigationBuilder(StackRouter, props);
  return <NavigationContent>{null}</NavigationContent>;
}
const Root = createNavigatorFactory<NavigatorTypeBagBase>(RootStack)();
const Screen = () => null;

const dispatch = (action: Parameters<typeof navigationRef.dispatch>[0]) =>
  act(() => navigationRef.dispatch(action));
const openFlow = () => dispatch(StackActions.push(RootNames.StackTransaction));
const goBack = () => dispatch(StackActions.pop());

/** What the layer does when one of its actions opens a page under it. */
const leaveFor = (open: () => void) => {
  const coveredPageKey = getCoveredRootPageKey();
  open();
  reopenHistoryLayerOnReturn({ coveredPageKey, pages });
  act(() => setBrowserState(hidden));
};

const expectReopened = () =>
  expect(getBrowserStateSnapshot()).toMatchObject({
    isShowBrowser: true,
    isShowHistory: true,
    historyPages: pages,
  });
const expectHidden = () =>
  expect(getBrowserStateSnapshot()).toMatchObject({
    isShowBrowser: false,
    isShowHistory: false,
  });

beforeEach(async () => {
  resetTabsStore();
  await hydrateBrowserTabs(async () => ({
    activeTabId: 'first',
    tabs: ['first', 'second'].map(id => ({
      id,
      isDapp: true,
      openTime: 1,
      url: `https://${id}.example`,
      initialUrl: `https://${id}.example`,
    })),
  }));
  setBrowserState({ ...hidden, isShowBrowser: true, isShowHistory: true });
  render(
    <NavigationContainer ref={navigationRef}>
      <Root.Navigator>
        <Root.Screen name={RootNames.StackRoot} component={Screen} />
        <Root.Screen name={RootNames.StackTransaction} component={Screen} />
        <Root.Screen name={RootNames.Unlock} component={Screen} />
      </Root.Navigator>
    </NavigationContainer>,
  );
});

afterEach(() => {
  resetTabsStore();
  setBrowserState(hidden);
});

it('opens the browser and the layer on the pages left, once the user is back', () => {
  leaveFor(openFlow);
  expectHidden();

  goBack();
  expectReopened();
});

it('waits until every page above the covered one is gone', () => {
  leaveFor(openFlow);
  openFlow();
  goBack();
  expectHidden();

  // The send page swaps itself for another one when the token's wallet changes.
  dispatch(StackActions.replace(RootNames.StackTransaction));
  expectHidden();

  goBack();
  expectReopened();
});

it('shows the sheets at once on every return, and slides them otherwise', () => {
  // Kept while its sheet is closed, like the sheets of the browser and layer.
  const { result } = renderHook(useShowAtOnceOnReturn);
  const expectReturnAtOnce = () => {
    leaveFor(openFlow);
    expect(result.current.animationConfigs).toBeUndefined();
    goBack();
    expect(result.current.animationConfigs).toBe(AT_ONCE);
    act(() => result.current.onSheetUp());
    expect(result.current.animationConfigs).toBeUndefined();
  };
  expectReturnAtOnce();

  act(() => setBrowserState({ isShowHistory: false }));
  expect(result.current.animationConfigs).toBeUndefined();
  act(() => setBrowserState({ isShowHistory: true }));
  expect(result.current.animationConfigs).toBeUndefined();
  act(() => result.current.onSheetUp());

  expectReturnAtOnce();
});

it('comes back once: closing the browser afterwards keeps it closed', () => {
  leaveFor(openFlow);
  goBack();
  act(() => setBrowserState(hidden));

  openFlow();
  goBack();
  expectHidden();
});

it('stays on Home after a flow that ends there by itself', () => {
  leaveFor(openFlow);
  dispatch(StackActions.replace(RootNames.StackRoot));
  expectHidden();

  goBack();
  expectHidden();
});

it('stays closed when the navigation is reset, as locking the app does', () => {
  leaveFor(openFlow);
  act(() =>
    navigationRef.resetRoot({ index: 0, routes: [{ name: RootNames.Unlock }] }),
  );
  expectHidden();

  act(() =>
    navigationRef.resetRoot({
      index: 0,
      routes: [{ name: RootNames.StackRoot }],
    }),
  );
  expectHidden();
});

it.each([
  ['closed', () => browserApis.closeTab('first')],
  ['left for another one', () => browserApis.switchToTab('second')],
])('stays closed when the tab was %s meanwhile', (_, change) => {
  leaveFor(openFlow);
  act(change);
  act(() => setBrowserState(hidden));
  goBack();
  expectHidden();
});

it('leaves a browser opened meanwhile as it is', () => {
  leaveFor(openFlow);
  act(() => setBrowserState({ isShowBrowser: true }));
  goBack();
  expect(getBrowserStateSnapshot()).toMatchObject({
    isShowBrowser: true,
    isShowHistory: false,
  });
});

it('does nothing when the page opened over nothing on the root navigation', () => {
  leaveFor(() => {});
  openFlow();
  goBack();
  expectHidden();
});

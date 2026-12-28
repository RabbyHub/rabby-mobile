import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import { Text } from '@/components/Typography';
import {
  browserApis,
  getBrowserStateSnapshot,
  hydrateBrowserTabs,
  resetTabsStore,
  setBrowserState,
  useIsBrowserHistoryShown,
} from './useBrowser';

const hidden = {
  isShowBrowser: false,
  isShowSearch: false,
  isShowManage: false,
  isShowHistory: false,
};

function Layer() {
  return <Text>{useIsBrowserHistoryShown() ? 'history' : 'page'}</Text>;
}

const openHistory = () =>
  act(() => browserApis.setPartialBrowserState({ isShowHistory: true }));

describe('browser history layer visibility', () => {
  beforeEach(async () => {
    resetTabsStore();
    setBrowserState({ ...hidden, isShowBrowser: true });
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
    render(<Layer />);
  });

  afterEach(() => {
    screen.unmount();
    resetTabsStore();
    setBrowserState(hidden);
  });

  it('opens above the page and closes back to it', () => {
    openHistory();
    expect(screen.getByText('history')).toBeTruthy();

    act(() => browserApis.setPartialBrowserState({ isShowHistory: false }));
    expect(screen.getByText('page')).toBeTruthy();
  });

  it.each([
    ['the browser closes', { isShowBrowser: false }],
    ['search opens', { isShowSearch: true }],
    ['the tab manager opens', { isShowManage: true }],
  ])('goes away when %s, and does not come back with the page', (_, next) => {
    openHistory();
    act(() => setBrowserState(next));
    expect(screen.getByText('page')).toBeTruthy();

    act(() =>
      setBrowserState({
        isShowBrowser: true,
        isShowSearch: false,
        isShowManage: false,
      }),
    );
    expect(screen.getByText('page')).toBeTruthy();
  });

  it.each([
    ['the layer closes', { isShowHistory: false }],
    ['the browser closes', { isShowBrowser: false }],
  ])('forgets the pages it came back to when %s', (_, next) => {
    act(() =>
      browserApis.setPartialBrowserState({
        isShowHistory: true,
        historyPages: { accountKey: '0xa', state: { routes: [] } },
      }),
    );
    expect(getBrowserStateSnapshot().historyPages).toBeDefined();

    act(() => setBrowserState(next));
    expect(getBrowserStateSnapshot().historyPages).toBeUndefined();
  });

  it('cannot open without a visible page', () => {
    act(() => setBrowserState({ isShowBrowser: false }));
    openHistory();
    expect(screen.getByText('page')).toBeTruthy();
  });

  it('closes when another tab takes the page over', () => {
    openHistory();
    act(() => browserApis.switchToTab('second'));
    expect(screen.getByText('page')).toBeTruthy();
  });
});

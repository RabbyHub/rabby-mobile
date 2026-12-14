import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from '@/components/Typography';
import { StoreActivityBoundary } from '@/hooks/storeActivity/StoreActivityBoundary';
import {
  hydrateBrowserTabs,
  resetTabsStore,
  useOngoingBrowserTabs,
} from './useBrowser';

function Windows() {
  const { displayedTabs, activeTabId } = useOngoingBrowserTabs();
  return (
    <Text>{`${activeTabId}:${displayedTabs
      .map(tab => tab.id)
      .join(',')}`}</Text>
  );
}

function scene(active: boolean) {
  return (
    <StoreActivityBoundary active={active} label="ongoing-tabs">
      <Windows />
    </StoreActivityBoundary>
  );
}

it('pauses hidden Ongoing windows and catches up to the latest Dapp tabs', async () => {
  const restore = (activeTabId: string) =>
    hydrateBrowserTabs(async () => ({
      activeTabId,
      tabs: [activeTabId, 'other'].map(id => ({
        id,
        isDapp: id === activeTabId,
        openTime: 1,
        url: '',
        initialUrl: '',
      })),
    }));
  await restore('first');
  const view = render(scene(false));
  try {
    await act(async () => {
      await restore('second');
      await restore('latest');
    });
    expect(screen.getByText('first:first')).toBeTruthy();
    view.rerender(scene(true));
    expect(screen.getByText('latest:latest')).toBeTruthy();
  } finally {
    view.unmount();
    resetTabsStore();
  }
});

import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { BrowserHistoryLayer } from './index';

// Component contract: this host is mounted together with Home, so it must not
// pull in the history screens before the entry is used.
const mockPopupRequested = jest.fn();
let mockShown = false;

jest.mock('@/hooks/browser/useBrowser', () => ({
  useIsBrowserHistoryShown: () => mockShown,
}));
jest.mock('@/perfs/loadables/appNavigationGlobals', () => ({
  // Reading the export is what makes the real loadable fetch the module.
  get BrowserHistoryPopup() {
    mockPopupRequested();
    const RN = require('react-native');
    return () => <RN.Text>popup</RN.Text>;
  },
}));

it('requests the history popup only once the entry is used', () => {
  const { rerender } = render(<BrowserHistoryLayer />);
  rerender(<BrowserHistoryLayer />);
  expect(mockPopupRequested).not.toHaveBeenCalled();
  expect(screen.queryByText('popup')).toBeNull();

  mockShown = true;
  rerender(<BrowserHistoryLayer />);
  expect(screen.getByText('popup')).toBeTruthy();

  // Stays, so that the sheet can play its closing animation.
  mockShown = false;
  rerender(<BrowserHistoryLayer />);
  expect(screen.getByText('popup')).toBeTruthy();
});

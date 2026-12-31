import React from 'react';
import { act, render } from '@testing-library/react-native';
import { BrowserManage } from './index';

const mockTabListMount = jest.fn();
let mockAppState = 'active';

jest.mock('@react-native-community/hooks', () => ({
  useAppState: () => mockAppState,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {}, isLight: true }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (factory: unknown) => factory,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/PillsSwitch', () => ({ PillsSwitch: () => null }));
jest.mock('@/components2024/DropDownMenu', () => ({
  DropDownMenuView: () => null,
}));
jest.mock('@/assets2024/icons/browser', () => ({
  RcIconAddPlusCircle: () => null,
  ReactIconHome: () => null,
}));
jest.mock('@/hooks/browser/useBrowser', () => ({
  useBrowser: () => ({}),
}));
jest.mock('@/hooks/browser/useBrowserHistory', () => ({
  useBrowserHistory: () => ({}),
}));
jest.mock('react-native-collapsible-tab-view', () => ({
  Tabs: {
    Container: ({ children }: React.PropsWithChildren) => children,
    Tab: ({ children }: React.PropsWithChildren) => children,
  },
}));
jest.mock('../BrowserSearch', () => ({ BrowserSearch: () => null }));
jest.mock('./BrowserBookmarkList', () => ({ BrowserBookmarkList: () => null }));
jest.mock('./BrowserHistoryList', () => ({ BrowserHistoryList: () => null }));
jest.mock('./BrowserTabList', () => {
  const { useEffect } = require('react');
  return {
    BrowserTabList: () => {
      useEffect(() => {
        mockTabListMount();
      }, []);
      return null;
    },
  };
});

describe('BrowserManage', () => {
  beforeEach(() => {
    mockTabListMount.mockClear();
    mockAppState = 'active';
  });

  it('builds the page once when the sheet opens', () => {
    render(<BrowserManage />);

    expect(mockTabListMount).toHaveBeenCalledTimes(1);
  });

  it('rebuilds the page after the app returns from the background', () => {
    const { rerender } = render(<BrowserManage />);

    mockAppState = 'background';
    act(() => rerender(<BrowserManage />));
    expect(mockTabListMount).toHaveBeenCalledTimes(1);

    mockAppState = 'active';
    act(() => rerender(<BrowserManage />));
    expect(mockTabListMount).toHaveBeenCalledTimes(2);
  });
});

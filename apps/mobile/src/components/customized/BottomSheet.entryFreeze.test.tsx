import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';

import { AppBottomSheetModal } from './BottomSheet';

const mockUsePresentationEntryGate = jest.fn();

jest.mock('@/utils/presentationEntryGate', () => ({
  usePresentationEntryGate: (options: unknown) => {
    mockUsePresentationEntryGate(options);
    return {
      supported: true,
      opened: false,
      revealed: false,
      openedAt: null,
      presentationStartedAt: null,
      presentationGeneration: 0,
      frozen: true,
      freezeKey: 'test',
      markStarted: jest.fn(),
      markOpened: jest.fn(),
      markClosed: jest.fn(),
    };
  },
  PresentationEntryFreeze: ({ children }: { children: React.ReactNode }) =>
    children,
}));

jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    BottomSheetModal: ReactModule.forwardRef(
      (
        { children }: { children: React.ReactNode },
        ref: React.Ref<unknown>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          present: jest.fn(),
          close: jest.fn(),
          dismiss: jest.fn(),
        }));
        return ReactModule.createElement(View, null, children);
      },
    ),
  };
});

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    colors2024: {},
    classicalColors: {
      'neutral-bg-1': '#fff',
      'neutral-line': '#ccc',
      'neutral-title-1': '#000',
    },
    styles: {},
  }),
  useThemeColors: () => ({
    'neutral-bg-1': '#fff',
    'neutral-line': '#ccc',
    'neutral-title-1': '#000',
  }),
  useThemeStyles: () => ({}),
}));
jest.mock('@/hooks/useAppLayout', () => ({
  useSafeAndroidBottomSizes: () => ({ safeSizes: {} }),
  useSafeSizes: () => ({ safeTop: 0 }),
}));
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => ({ left: 0, right: 0 }),
}));
jest.mock('@/devtools/bizMock/useBizMockModalRegistration', () => ({
  useBizMockModalRegistration: () => ({
    setInstance: jest.fn(),
    setActive: jest.fn(),
    markDismissed: jest.fn(),
  }),
}));
jest.mock('@/core/utils/perf', () => ({
  perfEvents: { subscribe: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles: (factory: unknown) => factory,
  createGetStyles2024: (factory: unknown) => factory,
  makeDebugBorder: () => ({}),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/AutoLockView', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../patches/refreshAutoLockUI', () => ({
  RefreshAutoLockBottomSheetBackdrop: () => null,
}));
jest.mock('../patches/BottomSheetBackdrop', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/core/apis/autoLock', () => ({
  uiRefreshTimeout: jest.fn(),
}));
jest.mock('@/core/apis/lock', () => ({
  subscribeAppLock: jest.fn(() => jest.fn()),
}));
jest.mock('@/core/native/utils', () => ({
  IS_IOS: false,
}));
jest.mock('@/core/utils/fonts', () => ({
  cleanSpecialSoloWeightFont: (style: unknown) => style,
}));

describe('AppBottomSheetModal Entry Freeze', () => {
  beforeEach(() => {
    mockUsePresentationEntryGate.mockClear();
  });

  it('keeps Entry Freeze enabled for dismissible sheets', () => {
    render(
      <AppBottomSheetModal>
        <Text>body</Text>
      </AppBottomSheetModal>,
    );

    expect(mockUsePresentationEntryGate).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true }),
    );
  });

  it('disables Entry Freeze for sheets retained after close', () => {
    render(
      <AppBottomSheetModal enableDismissOnClose={false}>
        <Text>body</Text>
      </AppBottomSheetModal>,
    );

    expect(mockUsePresentationEntryGate).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false }),
    );
  });
});

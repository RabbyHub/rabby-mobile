import React from 'react';
import { Keyboard, TouchableOpacity } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockClearBridgeHistoryRedDot = jest.fn(async () => undefined);
let mockHistoryProps: any = null;

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ key: 'bridge-route' }),
}));
jest.mock('react-native-reanimated', () => {
  const RNView = require('react-native').View;
  return {
    __esModule: true,
    default: { View: RNView },
    cancelAnimation: jest.fn(),
    Easing: { linear: jest.fn() },
    useAnimatedStyle: () => ({}),
    useSharedValue: () => ({ value: 0 }),
    withRepeat: jest.fn(v => v),
    withTiming: jest.fn(v => v),
  };
});
jest.mock('@/assets2024/icons/common/IconHistoryCC.svg', () => () => null);
jest.mock(
  '@/assets2024/icons/bridge/IconHistoryPendingBlue.svg',
  () => () => null,
);
jest.mock(
  '@/assets2024/icons/bridge/IconHistoryPendingYellow.svg',
  () => () => null,
);
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: Function }) => ({
    styles: getStyle({}),
    colors2024: { 'neutral-body': '#111' },
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: Function) => getStyle,
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: { address: '0xabc' },
  }),
}));
jest.mock('../hooks/historyPending', () => ({
  useBridgeHistoryPendingStore: (selector: (s: any) => any) =>
    selector({ pendingByScene: {} }),
}));
jest.mock('../hooks', () => ({
  useClearBridgeHistoryRedDot: () => mockClearBridgeHistoryRedDot,
}));
jest.mock('./BridgeHistory', () => ({
  BridgeTxHistory: (props: any) => {
    const ReactMock = require('react');
    const RNText = require('react-native').Text;
    mockHistoryProps = props;
    return ReactMock.createElement(
      RNText,
      { testID: 'bridge-history-modal' },
      String(props.visible),
    );
  },
}));

import { BridgeHeader } from './BridgeHeader';

describe('BridgeHeader lazy modal mounting', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHistoryProps = null;
  });

  it('defers mounting BridgeTxHistory until opened', async () => {
    const dismissSpy = jest
      .spyOn(Keyboard, 'dismiss')
      .mockImplementation(() => undefined);

    try {
      const view = render(<BridgeHeader />);

      expect(view.queryByTestId('bridge-history-modal')).toBeNull();

      await act(async () => {
        fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
        await Promise.resolve();
      });

      expect(view.getByTestId('bridge-history-modal').props.children).toBe(
        'true',
      );

      act(() => {
        mockHistoryProps.onClose();
      });
      expect(view.getByTestId('bridge-history-modal').props.children).toBe(
        'false',
      );
    } finally {
      dismissSpy.mockRestore();
    }
  });
});

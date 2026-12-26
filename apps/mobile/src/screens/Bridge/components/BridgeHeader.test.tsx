import React from 'react';
import { Keyboard, TouchableOpacity } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import {
  cancelAnimation,
  useSharedValue,
  withRepeat,
} from 'react-native-reanimated';
import type { BridgeHistoryPendingStatus } from '../utils/status';

const mockClearBridgeHistoryRedDot = jest.fn(async () => undefined);
let mockPending: BridgeHistoryPendingStatus = null;
const mockSetSettingVisible = jest.fn();
let mockSettingState = {
  visible: false,
  compareVisible: false,
  feeTier: 'normal',
};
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
    useSharedValue: jest.fn(
      () => require('react').useRef({ value: 0 }).current,
    ),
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
    selector({ pendingByScene: { 'bridge-route:0xabc': mockPending } }),
}));
jest.mock('../hooks', () => ({
  useClearBridgeHistoryRedDot: () => mockClearBridgeHistoryRedDot,
  useSetSettingVisible: () => mockSetSettingVisible,
  useSettingVisible: () => mockSettingState,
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
jest.mock('@/components/RabbyFeePopup', () => ({
  RabbyFeePopup: (props: any) => {
    const ReactMock = require('react');
    const RNText = require('react-native').Text;
    return ReactMock.createElement(
      RNText,
      { testID: 'bridge-fee-popup' },
      String(props.visible),
    );
  },
}));
jest.mock('@/components/RabbyFeePopup/CompareFee', () => ({
  CompareFee: (props: any) => {
    const ReactMock = require('react');
    const RNText = require('react-native').Text;
    return ReactMock.createElement(
      RNText,
      { testID: 'bridge-compare-fee' },
      String(props.visible),
    );
  },
}));

import { BridgeHeader } from './BridgeHeader';

describe('BridgeHeader lazy modal mounting', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPending = null;
    mockSettingState = {
      visible: false,
      compareVisible: false,
      feeTier: 'normal',
    };
    mockHistoryProps = null;
  });

  it('starts one animation only for a pending transfer and cancels it on clear or unmount', () => {
    const view = render(<BridgeHeader />);
    expect(useSharedValue).not.toHaveBeenCalled();

    mockPending = 'processing';
    view.rerender(<BridgeHeader />);
    expect(withRepeat).toHaveBeenCalledTimes(1);
    mockPending = 'pending';
    view.rerender(<BridgeHeader />);
    expect(withRepeat).toHaveBeenCalledTimes(1);
    expect(cancelAnimation).not.toHaveBeenCalled();

    mockPending = null;
    view.rerender(<BridgeHeader />);
    expect(cancelAnimation).toHaveBeenCalledTimes(1);
    mockPending = 'pending';
    view.rerender(<BridgeHeader />);
    expect(withRepeat).toHaveBeenCalledTimes(2);
    view.unmount();
    expect(cancelAnimation).toHaveBeenCalledTimes(2);
  });

  it('defers mounting BridgeTxHistory, RabbyFeePopup, and CompareFee until each modal opens', async () => {
    const dismissSpy = jest
      .spyOn(Keyboard, 'dismiss')
      .mockImplementation(() => undefined);

    try {
      const view = render(<BridgeHeader />);

      expect(view.queryByTestId('bridge-history-modal')).toBeNull();
      expect(view.queryByTestId('bridge-fee-popup')).toBeNull();
      expect(view.queryByTestId('bridge-compare-fee')).toBeNull();

      await act(async () => {
        fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
        await Promise.resolve();
      });

      expect(view.getByTestId('bridge-history-modal').props.children).toBe(
        'true',
      );
      expect(view.queryByTestId('bridge-fee-popup')).toBeNull();
      expect(view.queryByTestId('bridge-compare-fee')).toBeNull();

      act(() => {
        mockHistoryProps.onClose();
      });
      expect(view.getByTestId('bridge-history-modal').props.children).toBe(
        'false',
      );

      mockSettingState = {
        visible: true,
        compareVisible: true,
        feeTier: 'normal',
      };
      view.rerender(<BridgeHeader />);

      expect(view.getByTestId('bridge-fee-popup').props.children).toBe('true');
      expect(view.getByTestId('bridge-compare-fee').props.children).toBe(
        'true',
      );
    } finally {
      dismissSpy.mockRestore();
    }
  });
});

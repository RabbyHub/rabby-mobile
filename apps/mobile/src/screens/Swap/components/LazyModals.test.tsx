import React from 'react';
import { act, render } from '@testing-library/react-native';

let mockLongPressState: any = {
  visible: false,
  tokenItem: null,
  position: { x: 0, y: 0, height: 0 },
  tokenEntity: null,
};
const mockTrackedModalMounts = jest.fn();
const mockSwapModalMounts = jest.fn();

jest.mock('@/hooks/theme', () => {
  const classicalColors = {
    'neutral-bg-1': '#fff',
    'neutral-line': '#ddd',
    'neutral-body': '#666',
  };
  return {
    useTheme2024: ({ getStyle }: { getStyle: Function }) => ({
      styles: getStyle({
        colors: classicalColors,
        classicalColors,
        colors2024: {
          'neutral-line': '#ddd',
          'neutral-title-1': '#111',
          'neutral-title-2': '#fff',
          'neutral-body': '#666',
          'neutral-bg-1': '#fff',
          'neutral-bg-2': '#f8f8f8',
          'neutral-bg-4': '#eee',
        },
        isLight: true,
      }),
      isLight: true,
      colors2024: { 'neutral-bg-4': '#eee' },
      classicalColors,
    }),
  };
});

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: Function) => fn,
  createGetStyles: (fn: Function) => fn,
}));

jest.mock('@/core/dimensions', () => ({
  getDimensionsSnapshot: () => ({ width: 390, height: 844 }),
}));

jest.mock('@react-native-community/blur', () => ({
  BlurView: () => null,
}));

jest.mock('@/components', () => {
  const ReactMock = require('react');
  const RNView = require('react-native').View;
  return {
    AssetAvatar: () => ReactMock.createElement(RNView),
    Button: ({ title }: { title: string }) =>
      ReactMock.createElement(require('react-native').Text, null, title),
  };
});

jest.mock('../hooks', () => ({
  useLongPressTokenAtom: () => [mockLongPressState, jest.fn()],
}));

jest.mock('@/utils/text', () => ({
  ellipsisOverflowedText: (s: string) => s,
}));
jest.mock('@/utils/token', () => ({
  getTokenSymbol: (t: any) => t?.symbol || '',
  tokenItemToITokenItem: (t: any) => t,
}));
jest.mock('@/assets/icons/swap', () => ({
  RcIconSwapBottomArrow: () => null,
}));
jest.mock('@/screens/Home/components/AssetRenderItems', () => ({
  ExternalTokenRow: () => null,
}));
jest.mock('@/core/native/utils', () => ({
  IS_ANDROID: true,
}));
jest.mock('@/utils/math', () => ({
  formatAmount: (v: unknown) => String(v ?? '0'),
}));
jest.mock('@/utils/number', () => ({
  formatAssetUsdValue: (v: unknown) => String(v ?? '0'),
}));
jest.mock('@/constant/layout', () => ({
  RootNames: { TokenDetail: 'TokenDetail' },
}));
jest.mock('@/utils/navigation', () => ({
  navigateDeprecated: jest.fn(),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({ finalSceneCurrentAccount: null }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/utils/modalGate', () => ({
  MODAL_GATE_IDS: {
    swapTokenInfo: 'swapTokenInfo',
    swapModal: 'swapModal',
  },
}));
jest.mock('@/components/Modal/TrackedModal', () => ({
  TrackedModal: ({ visible, children }: any) => {
    const ReactMock = require('react');
    const RNText = require('react-native').Text;
    ReactMock.useEffect(() => {
      mockTrackedModalMounts();
    }, []);
    return ReactMock.createElement(
      require('react-native').View,
      { testID: 'tracked-modal-host' },
      ReactMock.createElement(
        RNText,
        { testID: 'tracked-visible' },
        String(visible),
      ),
      children,
    );
  },
}));
jest.mock('./Modal', () => ({
  SwapModal: ({ visible, children }: any) => {
    const ReactMock = require('react');
    const RNText = require('react-native').Text;
    ReactMock.useEffect(() => {
      mockSwapModalMounts();
    }, []);
    return ReactMock.createElement(
      require('react-native').View,
      { testID: 'swap-modal-host' },
      ReactMock.createElement(
        RNText,
        { testID: 'swap-modal-visible' },
        String(visible),
      ),
      children,
    );
  },
}));
jest.mock('@/components/Touchable/TouchableItem', () => {
  const ReactMock = require('react');
  const RNView = require('react-native').View;
  return ({ children }: any) => ReactMock.createElement(RNView, null, children);
});

import { TokenInfoPopup } from './TokenInfoPopup';
import { TwpStepApproveModal } from './TwoStepApproveModal';

describe('Lazy Swap modals', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLongPressState = {
      visible: false,
      tokenItem: null,
      position: { x: 0, y: 0, height: 0 },
      tokenEntity: null,
    };
  });

  it('TokenInfoPopup returns null until visible becomes true', () => {
    const view = render(<TokenInfoPopup />);
    expect(view.queryByTestId('tracked-modal-host')).toBeNull();
    expect(mockTrackedModalMounts).not.toHaveBeenCalled();

    mockLongPressState = {
      visible: true,
      tokenItem: { id: 'eth', chain: 'eth', symbol: 'ETH', amount: 1 },
      position: { x: 10, y: 20, height: 30 },
      tokenEntity: null,
    };
    view.rerender(<TokenInfoPopup />);
    expect(view.getByTestId('tracked-visible').props.children).toBe('true');
    expect(mockTrackedModalMounts).toHaveBeenCalledTimes(1);
  });

  it('TwpStepApproveModal stays unmounted until first open, then keeps SwapModal mounted on close', () => {
    const view = render(
      <TwpStepApproveModal
        open={false}
        onCancel={jest.fn()}
        onConfirm={jest.fn()}
      />,
    );
    expect(view.queryByTestId('swap-modal-host')).toBeNull();
    expect(mockSwapModalMounts).not.toHaveBeenCalled();

    act(() => {
      view.rerender(
        <TwpStepApproveModal
          open={true}
          onCancel={jest.fn()}
          onConfirm={jest.fn()}
        />,
      );
    });
    expect(view.getByTestId('swap-modal-visible').props.children).toBe('true');
    expect(mockSwapModalMounts).toHaveBeenCalledTimes(1);

    act(() => {
      view.rerender(
        <TwpStepApproveModal
          open={false}
          onCancel={jest.fn()}
          onConfirm={jest.fn()}
        />,
      );
    });
    expect(view.getByTestId('swap-modal-visible').props.children).toBe('false');
    expect(mockSwapModalMounts).toHaveBeenCalledTimes(1);
  });
});

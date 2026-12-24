import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockClearSwapHistoryRedDot = jest.fn(async () => 12345);
let mockHistorySheetProps: any = null;
const mockHistorySheetMounts = jest.fn();

jest.mock('@/assets2024/icons/common/IconHistoryCC.svg', () => () => null);
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: Function }) => ({
    styles: getStyle({}),
    colors2024: { 'neutral-body': '#111' },
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: Function) => getStyle,
}));
jest.mock('../hooks/history', () => ({
  useClearSwapHistoryRedDot: () => mockClearSwapHistoryRedDot,
}));
jest.mock('./SwapTxHistory', () => ({
  SwapTxHistory: (props: any) => {
    const ReactMock = require('react');
    const RNText = require('react-native').Text;
    mockHistorySheetProps = props;
    ReactMock.useEffect(() => {
      mockHistorySheetMounts();
    }, []);
    return ReactMock.createElement(
      RNText,
      { testID: 'swap-tx-history-sheet' },
      String(props.visible),
    );
  },
}));

import { SwapHeader } from './Header';

describe('SwapHeader lazy history sheet mounting', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHistorySheetProps = null;
  });

  it('does not mount SwapTxHistory until opened, then keeps it mounted across dismiss', async () => {
    const view = render(<SwapHeader isForMultipleAddress={false} />);

    expect(view.queryByTestId('swap-tx-history-sheet')).toBeNull();
    expect(mockHistorySheetMounts).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
      await Promise.resolve();
    });

    expect(view.getByTestId('swap-tx-history-sheet').props.children).toBe(
      'true',
    );
    expect(mockHistorySheetMounts).toHaveBeenCalledTimes(1);

    act(() => {
      mockHistorySheetProps.onDismiss();
    });

    expect(view.getByTestId('swap-tx-history-sheet').props.children).toBe(
      'false',
    );
    expect(mockHistorySheetMounts).toHaveBeenCalledTimes(1);
  });
});

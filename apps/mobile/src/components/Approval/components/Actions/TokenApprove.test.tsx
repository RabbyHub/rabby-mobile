import React, { type ComponentProps, type PropsWithChildren } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ethers } from 'ethers';
import { formatAmount } from '@/utils/number';
import TokenApprove from './TokenApprove';

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/assets/icons/token/default.svg', () => () => null);
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ classicalColors: {}, colors2024: {} }),
}));
jest.mock('@/components2024/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));
jest.mock('../../hooks/useCommonStyle', () => () => ({ subRowText: {} }));
jest.mock('../../hooks/useApprovalSecurityEngine', () => ({
  useApprovalSecurityEngine: () => ({ init: jest.fn() }),
}));
jest.mock('./components/Table', () => {
  const { View } = require('react-native');
  return { Table: View, Col: View, Row: View };
});
jest.mock('./components/SubTable', () => {
  const { View } = require('react-native');
  return { SubTable: View, SubCol: View, SubRow: View };
});
jest.mock('./components/SecurityListItem', () => ({
  SecurityListItem: () => null,
}));
jest.mock('./components/ViewMore', () => () => null);
jest.mock('./components/Values', () => {
  const { Text } = require('react-native');
  return {
    TokenAmount: ({ value }: { value: string }) => <Text>{value}</Text>,
    Interacted: () => null,
  };
});
jest.mock('@/assets/icons/sign/edit-pen-cc.svg', () => {
  const { View } = require('react-native');
  return () => <View testID="edit-amount" />;
});
jest.mock('@/screens/Approvals/icons', () => ({}));

// Keep the transaction encoder real while isolating its native dependencies.
jest.mock('@/core/utils/linking', () => ({}));
jest.mock('@/utils/i18n', () => ({}));
jest.mock('@/utils/tempo', () => ({}));
jest.mock('@/databases/entities/historyItem', () => ({}));

jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetView: require('react-native').View,
}));
jest.mock('@/components/customized/BottomSheet', () => {
  const { forwardRef, useState, useImperativeHandle } = require('react');
  return {
    AppBottomSheetModal: forwardRef(
      ({ children }: PropsWithChildren, ref: React.Ref<unknown>) => {
        const [open, setOpen] = useState(false);
        useImperativeHandle(ref, () => ({
          present: () => setOpen(true),
          close: () => setOpen(false),
        }));
        return open ? children : null;
      },
    ),
    AppBottomSheetModalTitle: () => null,
  };
});
jest.mock('@/components/Input', () => ({
  BottomSheetInput: require('react-native').TextInput,
}));
jest.mock('@/components/FooterButton/FooterButtonGroup', () => {
  const { Text } = require('react-native');
  return {
    FooterButtonGroup: ({ onConfirm }: { onConfirm: () => void }) => (
      <Text onPress={onConfirm}>Confirm</Text>
    ),
  };
});

const spender = '0x1111111111111111111111111111111111111111';
const unlimited = ethers.constants.MaxUint256.toString();
const balanceText = `${formatAmount('7')} TOK`;
const erc20 = new ethers.utils.Interface(['function approve(address,uint256)']);
const approve = (amount: string) =>
  erc20.encodeFunctionData('approve', [spender, amount]);
type Props = ComponentProps<typeof TokenApprove>;
const token = {
  symbol: 'TOK',
  decimals: 0,
  price: 1,
  raw_amount: unlimited,
  logo_url: 'token',
};
const props = {
  data: { token, spender } as Props['data'],
  requireData: {
    token: { ...token, raw_amount_hex_str: '0x7' },
  } as Props['requireData'],
  chain: {} as Props['chain'],
  raw: { data: approve(unlimited) },
  engineResults: [],
};

it('keeps the allowance and balance visible without offering edits when read-only', () => {
  render(<TokenApprove {...props} />);
  const amount = screen.getByText(unlimited);
  const balance = screen.getByText(balanceText);
  expect(screen.queryByTestId('edit-amount')).toBeNull();
  expect(amount).toBeDisabled();
  expect(balance).toBeDisabled();
  expect(balance).not.toHaveStyle({ textDecorationLine: 'underline' });
  fireEvent.press(amount);
  fireEvent.press(balance);
  expect(screen.queryByText('Confirm')).toBeNull();
});

it('removes an open amount editor when the approval becomes read-only', () => {
  render(<TokenApprove {...props} onChange={jest.fn()} />);
  fireEvent.press(screen.getByText(unlimited));
  expect(screen.getByDisplayValue(unlimited)).toBeOnTheScreen();

  screen.rerender(<TokenApprove {...props} />);
  expect(screen.queryByDisplayValue(unlimited)).toBeNull();
});

it('preserves both the balance shortcut and manual edits for editable approvals', () => {
  const onChange = jest.fn();
  render(<TokenApprove {...props} onChange={onChange} />);
  fireEvent.press(screen.getByText(balanceText));
  expect(onChange).toHaveBeenCalledWith({ data: approve('7') });

  fireEvent.press(screen.getByTestId('edit-amount'));
  fireEvent(screen.getByDisplayValue(unlimited), 'change', {
    nativeEvent: { text: '1' },
  });
  fireEvent.press(screen.getByText('Confirm'));
  expect(onChange).toHaveBeenLastCalledWith({ data: approve('1') });
});

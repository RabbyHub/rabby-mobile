import React, { type ComponentProps, type PropsWithChildren } from 'react';
import { render, screen } from '@testing-library/react-native';
import Actions from './index';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { symbol?: string }) =>
      options?.symbol ? `${key}:${options.symbol}` : key,
  }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: (opts?: { getStyle?: any }) => ({
    styles:
      opts?.getStyle?.getStyles?.({
        colors2024: {},
        classicalColors: {},
        colors: {},
      }) ?? {},
    colors2024: {},
    classicalColors: {},
    colors: {},
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/assets/icons/approval/edit-arrow-right.svg', () => () => null);
jest.mock('@/components/Chain/ChainIconImage', () => () => null);
jest.mock('@/components/Tip', () => ({ Tip: () => null }));
jest.mock('../../hooks/useApprovalSecurityEngine', () => ({
  SecurityEngineScopeProvider: ({ children }: PropsWithChildren) => children,
}));
jest.mock('../OriginInfo', () => ({ OriginInfo: () => null }));
jest.mock('../NoActionAlert/NoActionAlert', () => ({
  NoActionAlert: () => null,
}));
jest.mock('../TxComponents/BalanceChangeWrapper', () => ({
  BalanceChangeWrapper: () => null,
}));
jest.mock('../TxComponents/ViewRawModal', () => ({ open: jest.fn() }));
jest.mock('./components/TransactionActionList', () => ({
  TransactionActionList: () => null,
}));
jest.mock('./utils', () => ({ getActionTypeText: () => 'Transaction action' }));

type ActionsProps = ComponentProps<typeof Actions>;

const props: ActionsProps = {
  account: {} as ActionsProps['account'],
  chain: {
    enum: 'BSC',
    name: 'BNB Chain',
    nativeTokenSymbol: 'BNB',
    nativeTokenDecimals: 18,
  } as ActionsProps['chain'],
  data: { cancelTx: {} },
  requireData: null,
  engineResults: [],
  txDetail: { pre_exec: { success: true } } as ActionsProps['txDetail'],
  raw: { value: '0xDe0b6b3a7640000' },
  onChange: jest.fn(),
  isSpeedUp: false,
};

const paymentLabel = 'page.signTx.contractCall.payNativeToken:BNB';

describe('Actions native token payment', () => {
  it('shows the payment for an eligible single action', () => {
    render(<Actions {...props} />);

    expect(screen.getByText(paymentLabel)).toBeOnTheScreen();
    expect(screen.getByText('1 BNB')).toBeOnTheScreen();
  });

  it('omits the payment for zero value', () => {
    render(<Actions {...props} raw={{ value: '0x0' }} />);

    expect(screen.queryByText(paymentLabel)).not.toBeOnTheScreen();
  });

  it('omits the additional payment row for contract deployment', () => {
    render(<Actions {...props} data={{ deployContract: {} }} />);

    expect(screen.queryByText(paymentLabel)).not.toBeOnTheScreen();
  });

  it('omits the additional payment row for multi-actions', () => {
    render(
      <Actions
        {...props}
        multiAction={{
          actionList: [props.data, props.data],
          requireDataList: [null, null],
          engineResultList: [[], []],
        }}
      />,
    );

    expect(screen.queryByText(paymentLabel)).not.toBeOnTheScreen();
  });
});

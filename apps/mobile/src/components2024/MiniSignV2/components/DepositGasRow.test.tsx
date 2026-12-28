import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import type { SignatureManager } from '../state/SignatureManager';
import type { SignatureStatus } from '../state/types';
import { DepositGasRow } from './DepositGasRow';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: {}, styles: {} }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/CustomSkeleton', () => ({
  CustomSkeleton: () => {
    const View = require('react-native').View;
    return <View testID="gas-skeleton" />;
  },
}));
jest.mock('@/utils/chain', () => ({ findChain: () => ({ serverId: 'arb' }) }));
jest.mock('../state/SignatureInstanceContext', () => ({
  SignatureInstanceProvider: ({ children }: React.PropsWithChildren) =>
    children,
}));
jest.mock('@/screens/Bridge/components/BridgeShowMore', () => ({
  DirectSignGasInfo: ({
    supportDirectSign,
    loading,
  }: {
    supportDirectSign: boolean;
    loading: boolean;
  }) => {
    const Text = require('react-native').Text;
    return supportDirectSign && !loading ? (
      <>
        <Text>page.transactions.detail.GasFee</Text>
        <Text accessibilityRole="button">$0.23</Text>
      </>
    ) : null;
  },
}));

const feeLabel = 'page.transactions.detail.GasFee';
const sponsoredFee = 'page.swap.rabbyFee.free · $0';
const insufficientGas = 'page.signFooterBar.gasless.notEnough';
const retryLabel = 'page.signFooterBar.resend';

const setup = (
  ctx: object,
  status: SignatureStatus = 'ready',
  hasCurrentGasResult = true,
  loading = false,
  hideSponsored = false,
) => {
  const state = {
    status,
    ctx: {
      txs: [{}],
      txsCalc: [{ preExecResult: { pre_exec: { success: true } } }],
      ...ctx,
    },
  };
  const instance = {
    getState: () => state,
    subscribe: () => () => {},
  } as unknown as SignatureManager;
  const onRetry = jest.fn();
  return {
    onRetry,
    view: render(
      <DepositGasRow
        instance={instance}
        loading={loading}
        onRetry={onRetry}
        hasCurrentGasResult={hasCurrentGasResult}
        hideSponsored={hideSponsored}
      />,
    ),
  };
};

it.each([true, false])(
  'shows the sponsored fee when Free Gas is selected (native gas insufficient: %s)',
  isGasNotEnough => {
    const { view } = setup({ isGasNotEnough, useGasless: true });
    expect(view.getByText(feeLabel)).toBeTruthy();
    expect(view.getByText(sponsoredFee)).toBeTruthy();
    expect(view.queryByText(insufficientGas)).toBeNull();
    expect(view.queryByRole('button')).toBeNull();
  },
);

it.each([undefined, { is_gasless: false }])(
  'shows the editable fee for a payable native estimate with subsidy response %p',
  gasless => {
    const { view } = setup({ isGasNotEnough: false, gasless });
    expect(view.getByText(feeLabel)).toBeTruthy();
    expect(view.getByRole('button', { name: '$0.23' })).toBeTruthy();
    expect(view.queryByText(insufficientGas)).toBeNull();
  },
);

it.each(['native', 'gasAccount'])(
  'keeps the %s gas controls available without a retry action for insufficient gas',
  gasMethod => {
    const { view } = setup({
      gasMethod,
      isGasNotEnough: true,
      disabledProcess: true,
    });
    expect(view.getByRole('button', { name: '$0.23' })).toBeTruthy();
    expect(view.queryByText(retryLabel)).toBeNull();
  },
);

it('hides a stale sponsored estimate when the current input has no transaction batch', () => {
  const { view } = setup(
    { useGasless: true, isGasNotEnough: true },
    'ready',
    false,
  );
  expect(view.getByText(feeLabel)).toBeTruthy();
  expect(view.getByText('-')).toBeTruthy();
  expect(view.queryByText(sponsoredFee)).toBeNull();
  expect(view.queryByText(insufficientGas)).toBeNull();
});

it('shows the skeleton during transaction preparation and the first estimate', () => {
  const { view } = setup({}, 'idle', false, true);
  expect(view.getByTestId('gas-skeleton')).toBeTruthy();
  expect(view.queryByText('-')).toBeNull();
});

it.each(['prefetching', 'idle'] as const)(
  'shows a placeholder while the signer is %s',
  status => {
    const { view } = setup({}, status);
    expect(view.getByText(feeLabel)).toBeTruthy();
    expect(!!view.queryByTestId('gas-skeleton')).toBe(status === 'prefetching');
    expect(!!view.queryByText('-')).toBe(status === 'idle');
    expect(view.queryByText('$0.23')).toBeNull();
  },
);

it('keeps the fee label and a retry action after the estimate fails', () => {
  const { view, onRetry } = setup({}, 'prefetch_failure');
  expect(view.getByText(feeLabel)).toBeTruthy();
  expect(view.getByText('-')).toBeTruthy();
  expect(view.getByText('page.signTx.swap.simulationFailed')).toBeTruthy();
  fireEvent.press(view.getByText(retryLabel));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('keeps the fee row visible alongside a blocked transaction', () => {
  const { view } = setup({ isBlocked: true });
  expect(view.getByText(feeLabel)).toBeTruthy();
  expect(
    view.getByText('common.dialogs.blockedTransaction.content'),
  ).toBeTruthy();
  expect(view.queryByRole('button')).toBeNull();
});

it('shows the payable fee when the deposit uses a funded GasAccount', () => {
  const { view } = setup({
    gasMethod: 'gasAccount',
    gasAccount: { is_gas_account: true, balance_is_enough: true },
    noCustomRPC: true,
    isGasNotEnough: true,
  });
  expect(view.getByText(feeLabel)).toBeTruthy();
  expect(view.getByRole('button', { name: '$0.23' })).toBeTruthy();
  expect(view.queryByText(insufficientGas)).toBeNull();
});

it('clears the previous fee while a gas change is being checked', () => {
  const { view } = setup({
    gasPaymentPending: true,
    useGasless: true,
    isGasNotEnough: true,
  });
  expect(view.getByText(feeLabel)).toBeTruthy();
  expect(view.getByTestId('gas-skeleton')).toBeTruthy();
  expect(view.queryByText(sponsoredFee)).toBeNull();
  expect(view.queryByText(insufficientGas)).toBeNull();
});

it('keeps simulation errors visible even if gas is sponsored', () => {
  const { view, onRetry } = setup({
    useGasless: true,
    isGasNotEnough: true,
    txsCalc: [{ preExecResult: { pre_exec: { success: false } } }],
  });
  expect(view.getByText(sponsoredFee)).toBeTruthy();
  expect(view.getByText('page.signTx.swap.simulationFailed')).toBeTruthy();
  expect(view.queryByText(insufficientGas)).toBeNull();
  fireEvent.press(view.getByText(retryLabel));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

describe('hideSponsored', () => {
  it('hides the row when loading or silently sponsored ($0)', () => {
    expect(setup({}, 'idle', false, true, true).view.toJSON()).toBeNull();
    expect(
      setup(
        { isGasNotEnough: true, useGasless: true },
        'ready',
        true,
        false,
        true,
      ).view.toJSON(),
    ).toBeNull();
  });

  it('keeps payable native gas and GasAccount fees visible before signing', () => {
    const nativeView = setup(
      { isGasNotEnough: false },
      'ready',
      true,
      false,
      true,
    ).view;
    expect(nativeView.getByText(feeLabel)).toBeTruthy();
    expect(nativeView.getByRole('button', { name: '$0.23' })).toBeTruthy();

    const gasAccountView = setup(
      {
        gasMethod: 'gasAccount',
        gasAccount: { is_gas_account: true, balance_is_enough: true },
        noCustomRPC: true,
        isGasNotEnough: true,
      },
      'ready',
      true,
      false,
      true,
    ).view;
    expect(gasAccountView.getByText(feeLabel)).toBeTruthy();
    expect(gasAccountView.getByRole('button', { name: '$0.23' })).toBeTruthy();
  });

  it('shows gas shortage controls when gas is insufficient and not sponsored', () => {
    const { view } = setup(
      { gasMethod: 'native', isGasNotEnough: true, disabledProcess: true },
      'ready',
      true,
      false,
      true,
    );
    expect(view.getByRole('button', { name: '$0.23' })).toBeTruthy();
  });

  it('shows inline error with retry when simulation fails', () => {
    const { view, onRetry } = setup({}, 'prefetch_failure', true, false, true);
    expect(view.getByText('page.signTx.swap.simulationFailed')).toBeTruthy();
    expect(view.queryByText(feeLabel)).toBeNull();
    fireEvent.press(view.getByText(retryLabel));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

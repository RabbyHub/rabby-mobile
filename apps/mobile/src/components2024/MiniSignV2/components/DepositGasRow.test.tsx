import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import type { SignatureManager } from '../state/SignatureManager';
import { DepositGasRow } from './DepositGasRow';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: {} }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/SignRiskWarning', () => ({
  SignRiskWarning: () => null,
}));
jest.mock('@/utils/chain', () => ({ findChain: () => ({ serverId: 'arb' }) }));
jest.mock('../state/SignatureInstanceContext', () => ({
  SignatureInstanceProvider: ({ children }: React.PropsWithChildren) =>
    children,
}));
jest.mock('../state/useSignatureStore', () => ({
  useSignatureStoreOf: (instance: SignatureManager, select: Function) =>
    select(instance.getState()),
}));
jest.mock('./useDirectSignGasRow', () => ({
  useDirectSignGasRow: () => ({ gasSelectorHeaderProps: {}, gasTips: {} }),
}));
jest.mock(
  '@/components/Approval/components/TxComponents/GasSelector/SignMainnetGasSelectorHeader',
  () => ({
    SignMainnetHeaderContent: () => {
      const Text = require('react-native').Text;
      return <Text>Gas selector</Text>;
    },
  }),
);

const setup = (ctx: object, status = 'ready') => {
  const instance = {
    getState: () => ({
      status,
      ctx: {
        txs: [{}],
        txsCalc: [{ preExecResult: { pre_exec: { success: true } } }],
        ...ctx,
      },
    }),
  } as unknown as SignatureManager;
  const onRetry = jest.fn();
  return {
    onRetry,
    view: render(<DepositGasRow instance={instance} onRetry={onRetry} />),
  };
};

it.each([true, false])(
  'hides the gas controls for a sponsored deposit (gas shortage: %s)',
  isGasNotEnough => {
    expect(
      setup({ isGasNotEnough, useGasless: true }).view.toJSON(),
    ).toBeNull();
  },
);

it('shows the gas selector on the deposit form when native gas is insufficient', () => {
  const { view, onRetry } = setup({
    isGasNotEnough: true,
    disabledProcess: true,
  });
  expect(view.getByText('Gas selector')).toBeTruthy();
  fireEvent.press(view.getByText('page.signFooterBar.resend'));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('keeps the failed estimate retryable on the form', () => {
  const { view, onRetry } = setup({}, 'prefetch_failure');
  expect(view.getByText('page.signTx.swap.simulationFailed')).toBeTruthy();
  fireEvent.press(view.getByText('page.signFooterBar.resend'));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

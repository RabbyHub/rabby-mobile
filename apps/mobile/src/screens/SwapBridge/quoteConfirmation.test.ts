import type { SignatureFlowState } from '@/components2024/MiniSignV2/state/types';
import { GAS_ACCOUNT_INSUFFICIENT_TIP } from '../GasAccount/utils/gasAccountErrors';
import {
  confirmLabels,
  getQuoteConfirmReason,
  selectQuoteSignBlock,
} from './quoteConfirmation';

type Input = Parameters<typeof getQuoteConfirmReason>[0];
const quote: Input = {
  disabled: true,
  submitting: false,
  noDapps: false,
  marketClosed: false,
  hasTokens: true,
  hasAmount: true,
  insufficient: false,
  hasQuote: true,
  status: 'ready',
  riskUnchecked: false,
};

function signBlock(ctx: Partial<NonNullable<SignatureFlowState['ctx']>>) {
  return selectQuoteSignBlock({
    status: 'ready',
    ctx: { disabledProcess: true, noCustomRPC: true, ...ctx },
  } as SignatureFlowState);
}

it('uses the MiniSign result for the native-zero, Free Gas ineligible, empty GasAccount case', () => {
  const ctx = {
    gasMethod: 'gasAccount' as const,
    gasless: { is_gasless: false },
    isGasNotEnough: true,
    gasAccount: { balance_is_enough: false, chain_not_support: false },
  };
  const blocked = signBlock(ctx);
  expect(blocked).toBe('notEnoughGas');
  expect(
    getQuoteConfirmReason({
      ...quote,
      signBlock: blocked,
      riskUnchecked: true,
    }),
  ).toBe('notEnoughGas');
  expect(
    signBlock({
      ...ctx,
      gasAccount: { balance_is_enough: true, is_gas_account: true },
      disabledProcess: false,
    }),
  ).toBeUndefined();
  expect(
    signBlock({
      ...ctx,
      gasMethod: 'native',
      gasless: { is_gasless: true },
      useGasless: true,
      disabledProcess: false,
    }),
  ).toBeUndefined();
  expect(
    signBlock({ gasless: { is_gasless: false }, disabledProcess: false }),
  ).toBeUndefined();
  expect(selectQuoteSignBlock({ status: 'idle' })).toBeUndefined();
});

it('distinguishes GasAccount errors from a confirmed shortfall', () => {
  const gasMethod = 'gasAccount';
  expect(signBlock({ gasMethod, noCustomRPC: false })).toBe('customRPC');
  expect(
    signBlock({
      gasMethod,
      gasAccount: { chain_not_support: true, balance_is_enough: false },
    }),
  ).toBe('chainNotSupported');
  expect(
    signBlock({
      gasMethod,
      gasAccount: { err_msg: GAS_ACCOUNT_INSUFFICIENT_TIP.toUpperCase() },
    }),
  ).toBe('notEnoughGas');
  expect(
    signBlock({
      gasMethod,
      gasAccount: { err_msg: 'service error', balance_is_enough: false },
    }),
  ).toBe('gasAccountUnavailable');
  expect(
    signBlock({
      gasMethod,
      gasAccount: { balance_is_enough: true, is_gas_account: false },
    }),
  ).toBe('gasAccountUnavailable');
  expect(signBlock({ gasMethod })).toBe('gasAccountUnavailable');
});

it('only considers blocking native checks and handles unknown checks', () => {
  const error = (code: number) => ({
    code,
    level: 'forbidden' as const,
    msg: '',
  });
  expect(signBlock({ checkErrors: [error(3001)] })).toBe('notEnoughGas');
  expect(
    signBlock({
      isGasNotEnough: true,
      checkErrors: [error(3001), error(3006)],
    }),
  ).toBe('gasLimit');
  expect(
    signBlock({ checkErrors: [{ ...error(3006), level: 'warn' }, error(999)] }),
  ).toBe('signingUnavailable');
});

const cases: [Partial<Input>, keyof typeof confirmLabels][] = [
  [{ approving: true, submitting: true }, 'approving'],
  [{ submitting: true }, 'processing'],
  [{ noDapps: true, hasTokens: false }, 'noDapps'],
  [{ marketClosed: true, hasQuote: false }, 'marketClosed'],
  [{ hasTokens: false, insufficient: true }, 'selectTokens'],
  [{ sameToken: true }, 'differentTokens'],
  [{ insufficient: true, status: 'loading' }, 'insufficient'],
  [{ status: 'loading', hasQuote: false }, 'loading'],
  [{ status: 'noQuote' }, 'noQuote'],
  [{ status: undefined, hasQuote: false }, 'noQuote'],
];
it.each(cases)(
  'prioritizes %o over a stale signer error',
  (current, expected) => {
    const state = { ...quote, signBlock: 'notEnoughGas' as const, ...current };
    expect(getQuoteConfirmReason(state)).toBe(expected);
    expect(
      getQuoteConfirmReason({ ...state, disabled: false }),
    ).toBeUndefined();
  },
);

it('clears the hint when the amount is empty or zero, even after a gas error', () => {
  expect(
    getQuoteConfirmReason({
      ...quote,
      hasAmount: false,
      hasQuote: false,
      status: undefined,
      insufficient: true,
      signBlock: 'notEnoughGas',
    }),
  ).toBeUndefined();
});

it('explains the risk gate and provides a fallback for disabled quotes', () => {
  expect(getQuoteConfirmReason({ ...quote, riskUnchecked: true })).toBe('risk');
  expect(getQuoteConfirmReason(quote)).toBe('unavailable');
  expect(getQuoteConfirmReason({ ...quote, disabled: false })).toBeUndefined();
});

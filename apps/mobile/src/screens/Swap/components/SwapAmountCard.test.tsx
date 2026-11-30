import {
  AmountFormProvider,
  createAmountForm,
} from '@/screens/SwapBridge/state/amountForm';
import React from 'react';
import { act, render } from '@testing-library/react-native';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';

import {
  resolveSliderAmount,
  tokenAmountBn,
} from '@/screens/SwapBridge/state/swapFormMath';
import { SwapAmountCard } from './SwapAmountCard';
import { SwapTokenItem } from './Token';

jest.mock('./Token', () => ({ SwapTokenItem: () => null }));
jest.mock('@/hooks/reanimated', () => ({
  useValueFromSharedValue: (value: { value: number }) => value.value,
}));
jest.mock('react-native-reanimated', () => ({
  makeMutable: (value: number) => ({ value }),
}));
jest.mock('@/utils/tempo', () => ({}));

const unfundedToken: TokenItem = {
  id: 'eth',
  chain: 'eth',
  amount: 0,
  raw_amount_hex_str: '0x0',
  decimals: 18,
  name: 'Ethereum',
  symbol: 'ETH',
  display_symbol: 'ETH',
  optimized_symbol: 'ETH',
  logo_url: '',
  price: 1000,
  time_at: 0,
  is_core: true,
  is_verified: true,
  is_wallet: true,
};
const fundedToken = {
  ...unfundedToken,
  amount: 10,
  raw_amount_hex_str: '0x8ac7230489e80000',
};
const form = createAmountForm();
const { store: swapFormStore, control: swapAmountControl } = form;
const { actions } = swapFormStore.getState();

function card(token: TokenItem, balanceLoaded = true) {
  return (
    <AmountFormProvider value={form}>
      <SwapAmountCard
        token={token}
        chainId={token.chain}
        onTokenChange={jest.fn()}
        onValueChange={jest.fn()}
        resolveSliderAmount={value =>
          !balanceLoaded
            ? null
            : resolveSliderAmount({
                balance: tokenAmountBn(token),
                value,
                isGasToken: false,
              })
        }
      />
    </AmountFormProvider>
  );
}

function releaseSlider(rendered: ReturnType<typeof render>, value: number) {
  const slider = rendered.UNSAFE_getByType(SwapTokenItem);
  act(() => {
    slider.props.onGestureStart();
    swapAmountControl.value = value;
    slider.props.onGestureComplete(value);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  actions.resetAmount();
});
afterEach(() => {
  actions.resetAmount();
  jest.useRealTimers();
});

it('keeps the zero placeholder editable as an empty string after initialization and reset', () => {
  const rendered = render(card(fundedToken));
  const inputValue = () => rendered.UNSAFE_getByType(SwapTokenItem).props.value;
  expect(inputValue()).toBe('');
  releaseSlider(rendered, 50);
  expect(inputValue()).toBe('5');
  act(actions.resetAmount);
  expect(inputValue()).toBe('');
});

it('commits the released percentage when the same token balance arrives', () => {
  const rendered = render(card(unfundedToken, false));
  releaseSlider(rendered, 50);
  expect(swapFormStore.getState().committed).toBe('');

  rendered.rerender(card(fundedToken));
  expect(swapFormStore.getState().committed).toBe('5');
  expect(rendered.UNSAFE_getByType(SwapTokenItem).props.value).toBe('5');

  rendered.rerender(
    card({
      ...fundedToken,
      amount: 8,
      raw_amount_hex_str: '0x6f05b59d3b200000',
    }),
  );
  expect(swapFormStore.getState().committed).toBe('5');
  expect(rendered.UNSAFE_getByType(SwapTokenItem).props.value).toBe('5');
});

it.each([true, false])(
  'drops a percentage once a zero balance is known (initially loaded: %s)',
  initiallyLoaded => {
    const rendered = render(card(unfundedToken, initiallyLoaded));
    releaseSlider(rendered, 100);
    rendered.rerender(card(unfundedToken));
    expect(swapFormStore.getState().pendingSlider).toBeNull();
    expect(swapAmountControl.value).toBe(0);
    rendered.rerender(card(fundedToken));
    expect(swapFormStore.getState().committed).toBe('');
    expect(swapFormStore.getState().isMax).toBe(false);
  },
);

it.each([
  [
    'manual input',
    () => actions.setAmountFromInput({ draft: '3', slider: 0 }),
    '3',
  ],
  ['form reset', actions.resetAmount, ''],
] as const)(
  'lets a newer %s supersede the gesture',
  (_name, update, expected) => {
    const rendered = render(card(unfundedToken, false));
    releaseSlider(rendered, 50);
    act(update);
    act(() => {
      jest.advanceTimersByTime(300);
    });

    rendered.rerender(card(fundedToken));
    expect(swapFormStore.getState().committed).toBe(expected);
  },
);

it('discards the gesture when another token is selected before funding', () => {
  const rendered = render(card(unfundedToken, false));
  releaseSlider(rendered, 50);

  rendered.rerender(card({ ...unfundedToken, id: 'usdc' }));
  rendered.rerender(card(fundedToken));
  expect(swapFormStore.getState().committed).toBe('');
});

it('ignores a release delivered after the form is reset', () => {
  const rendered = render(card(unfundedToken, false));
  const slider = rendered.UNSAFE_getByType(SwapTokenItem);
  act(() => {
    slider.props.onGestureStart();
    actions.resetAmount();
    slider.props.onGestureComplete(50);
  });

  rendered.rerender(card(fundedToken));
  expect(swapFormStore.getState().committed).toBe('');
});

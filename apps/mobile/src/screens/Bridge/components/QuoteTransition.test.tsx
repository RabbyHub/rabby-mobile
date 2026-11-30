import React from 'react';
import { act, render } from '@testing-library/react-native';
import { jest as timers } from '@jest/globals';
import * as Reanimated from 'react-native-reanimated';
import { BridgeQuoteTransitionContext } from '../state/quoteTransitionControl';
import { useQuoteFluxStyle } from './QuoteTransition';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    withSequence: jest.fn(actual.withSequence),
  };
});

function Price() {
  useQuoteFluxStyle(true);
  return null;
}

it('animates only the price from the Bridge page whose source changed', async () => {
  jest.useFakeTimers();
  const sequences = jest.mocked(Reanimated.withSequence);
  try {
    const first = Reanimated.makeMutable(0);
    const other = Reanimated.makeMutable(0);
    render(
      <>
        <BridgeQuoteTransitionContext.Provider value={first}>
          <Price />
        </BridgeQuoteTransitionContext.Provider>
        <BridgeQuoteTransitionContext.Provider value={other}>
          <Price />
        </BridgeQuoteTransitionContext.Provider>
        <Price />
      </>,
    );
    await act(() => timers.advanceTimersByTimeAsync(32));
    sequences.mockClear();
    act(() => {
      first.set(value => value + 1);
    });
    await act(() => timers.advanceTimersByTimeAsync(48));
    expect(sequences).toHaveBeenCalledTimes(1);
  } finally {
    sequences.mockClear();
    jest.useRealTimers();
  }
});

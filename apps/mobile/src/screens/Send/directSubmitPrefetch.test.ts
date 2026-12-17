import {
  isPositiveSendAmount,
  isSendAmountSettledForPrefetch,
} from './directSubmitPrefetch';

describe('isPositiveSendAmount', () => {
  it.each([undefined, null, '', '0', '0.0', '-1', 'abc'])(
    'rejects %p',
    amount => {
      expect(isPositiveSendAmount(amount)).toBe(false);
    },
  );

  it.each(['1', '0.000001', '123.45'])('accepts %p', amount => {
    expect(isPositiveSendAmount(amount)).toBe(true);
  });
});

describe('isSendAmountSettledForPrefetch', () => {
  it('prefetches once the debounced amount has caught up', () => {
    expect(
      isSendAmountSettledForPrefetch({
        latestAmount: '1.5',
        stableAmount: '1.5',
      }),
    ).toBe(true);
  });

  it('waits while the user is still changing the amount', () => {
    expect(
      isSendAmountSettledForPrefetch({
        latestAmount: '1.55',
        stableAmount: '1.5',
      }),
    ).toBe(false);
  });

  it('does not prefetch the cleared amount right after a send', () => {
    // The latest amount is cleared at once; the debounced one lags 300ms.
    expect(
      isSendAmountSettledForPrefetch({ latestAmount: '', stableAmount: '1.5' }),
    ).toBe(false);
  });

  it('does not prefetch once both amounts are cleared', () => {
    expect(
      isSendAmountSettledForPrefetch({ latestAmount: '', stableAmount: '' }),
    ).toBe(false);
  });

  it('does not prefetch a zero amount', () => {
    expect(
      isSendAmountSettledForPrefetch({ latestAmount: '0', stableAmount: '0' }),
    ).toBe(false);
  });
});

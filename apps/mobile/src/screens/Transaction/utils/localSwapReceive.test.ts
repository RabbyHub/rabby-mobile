import type { ReceiveTokenItem } from '@rabby-wallet/rabby-action';

import { pickLocalSwapReceiveToken } from './localSwapReceive';

const USDT = '0x55d398326f99059fF775485246999027B3197955';

// a 10% slippage swap: the quote said 748.811, the floor is 673.93
const makeReceiveToken = (
  overrides: Partial<ReceiveTokenItem> = {},
): ReceiveTokenItem =>
  ({
    id: USDT,
    chain: 'bsc',
    symbol: 'USDT',
    decimals: 18,
    price: 1,
    amount: 748.811,
    min_amount: 673.9299,
    min_raw_amount: '673929900000000000000',
    ...overrides,
  } as ReceiveTokenItem);

describe('pickLocalSwapReceiveToken', () => {
  it('shows the amount the synced history row received', () => {
    const token = pickLocalSwapReceiveToken(makeReceiveToken(), [
      {
        token_id: USDT.toLowerCase(),
        amount: 748.8112943684098,
        price: 0.99883,
      },
    ]);

    expect(token).toMatchObject({
      id: USDT,
      amount: 748.8112943684098,
      price: 0.99883,
    });
  });

  it('keeps the token price when the synced row has none', () => {
    const token = pickLocalSwapReceiveToken(makeReceiveToken(), [
      { token_id: USDT, amount: 748.8112943684098 },
    ]);

    expect(token?.price).toBe(1);
  });

  it('shows the simulated amount before the row is synced', () => {
    expect(pickLocalSwapReceiveToken(makeReceiveToken())?.amount).toBe(748.811);
  });

  it('ignores a synced receive of another token', () => {
    const token = pickLocalSwapReceiveToken(makeReceiveToken(), [
      { token_id: 'bsc', amount: 1.2 },
    ]);

    expect(token?.amount).toBe(748.811);
  });

  it('falls back to the slippage floor when the simulation found nothing', () => {
    expect(
      pickLocalSwapReceiveToken(makeReceiveToken({ amount: 0 }))?.amount,
    ).toBe(673.9299);
  });

  it('keeps a token without a floor as it is', () => {
    const wrapped = {
      id: 'bsc',
      chain: 'bsc',
      symbol: 'BNB',
      decimals: 18,
      price: 566.6,
      amount: 0.5,
    } as ReceiveTokenItem;

    expect(pickLocalSwapReceiveToken(wrapped)).toBe(wrapped);
    expect(pickLocalSwapReceiveToken(undefined)).toBeUndefined();
  });
});

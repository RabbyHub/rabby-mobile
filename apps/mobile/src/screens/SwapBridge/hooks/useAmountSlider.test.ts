import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { calculateSliderAmount } from './useAmountSlider';

jest.mock('@rabby-wallet/rabby-swap', () => ({ isSwapWrapToken: jest.fn() }));
jest.mock('@/utils/chain', () => ({ findChainByEnum: jest.fn() }));

const pathUSD = (rawAmount: number) =>
  ({
    decimals: 6,
    raw_amount_hex_str: `0x${rawAmount.toString(16)}`,
  } as TokenItem);

// 2.872e-8 pathUSD per gas, in 18 decimals
const TEMPO_PRICE = 28_720_000_000;

describe('calculateSliderAmount gas reserve', () => {
  it('leaves enough for the fee frozen by a Tempo 0x76 batch', () => {
    // balance 4.754109 pathUSD; a batch signed with 2,792,372 gas freezes
    // 0.080197 pathUSD before it runs.
    const result = calculateSliderAmount(100, pathUSD(4_754_109), {
      decimals: 6,
      limit: 5_000_000,
      normalPrice: TEMPO_PRICE,
    });
    expect(result).toEqual({ amount: '4.610509', useGasPrice: true });
    expect(4.754109 - Number(result!.amount)).toBeGreaterThanOrEqual(0.080197);
  });

  it('rounds the reserve up to the smallest token unit', () => {
    // 2,000,001 gas * 2.872e-8 = 0.05744002872 -> reserve 0.057441
    const result = calculateSliderAmount(100, pathUSD(1_000_000), {
      decimals: 6,
      limit: 2_000_001,
      normalPrice: TEMPO_PRICE,
    });
    expect(result).toEqual({ amount: '0.942559', useGasPrice: true });
  });

  it('falls back to the 2M reserve when the balance cannot cover 5M', () => {
    // 5M reserve = 0.1436, 2M reserve = 0.05744: 0.1 pathUSD keeps the old
    // 2M reserve instead of spending the whole balance.
    const result = calculateSliderAmount(100, pathUSD(100_000), {
      decimals: 6,
      limit: 5_000_000,
      fallbackLimit: 2_000_000,
      normalPrice: TEMPO_PRICE,
    });
    expect(result).toEqual({ amount: '0.04256', useGasPrice: true });
  });

  it('uses the full balance only when no reserve fits, as before', () => {
    const result = calculateSliderAmount(100, pathUSD(50_000), {
      decimals: 6,
      limit: 5_000_000,
      fallbackLimit: 2_000_000,
      normalPrice: TEMPO_PRICE,
    });
    expect(result).toEqual({ amount: '0.05', useGasPrice: false });
  });
});

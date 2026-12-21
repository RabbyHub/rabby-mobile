import { estDaily } from './format';

jest.mock('@/screens/TokenDetail/util', () => ({
  formatPercent: jest.fn(),
  formatUsdValueKMB: jest.fn(),
}));

describe('Lending estDaily', () => {
  it('returns placeholder when netWorth is empty or netApy is 0', () => {
    expect(estDaily('', 0.05)).toBe('--');
    expect(estDaily('1000', 0)).toBe('--');
  });

  it('preserves explicit signs for sub-cent gains and losses', () => {
    expect(estDaily('10', 0.05)).toBe('+$0.00');
    expect(estDaily('10', -0.05)).toBe('-$0.00');
  });

  it('formats >= $0.01 gains, losses, and zero netWorth cleanly', () => {
    expect(estDaily('10000', 0.1)).toBe('+$2.74');
    expect(estDaily('10000', -0.1)).toBe('-$2.74');
    expect(estDaily('0', 0.05)).toBe('$0.00');
  });
});

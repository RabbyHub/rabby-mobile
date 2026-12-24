import { getTokenIcon, SYMBOL_MAP } from './tokenIcon';

describe('tokenIcon', () => {
  it('returns the default icon when symbol is missing', () => {
    expect(getTokenIcon('')).toContain('default.');
  });

  it('uses SYMBOL_MAP aliases before resolving icons', () => {
    expect(SYMBOL_MAP['DAI.e']).toBe('DAI');
    expect(getTokenIcon('DAI.e')).toContain('/dai/');
  });

  it('falls back to the default icon for unknown symbols', () => {
    expect(getTokenIcon('NOT_A_REAL_TOKEN')).toContain('default.');
  });

  it.each([
    ['PT-sUSDE-7MAY2026', 'sUSDe'],
    ['PT sUSDe July', 'sUSDe'],
    ['ptsusde', 'sUSDe'],
    ['PT-USDe-7MAY2026', 'USDe'],
    ['PT eUSDe May', 'eUSDe'],
    ['PT-USDG-25FEB2027', 'USDG'],
    ['PT-srUSDe-22OCT2026', 'srUSDe'],
  ])('uses the underlying icon for %s', (symbol, underlying) => {
    expect(getTokenIcon(symbol)).toBe(getTokenIcon(underlying));
    expect(getTokenIcon(symbol)).not.toContain('default.');
  });

  it('falls back to the default icon for an unknown PT underlying', () => {
    expect(getTokenIcon('PT-UNKNOWN-1JAN2030')).toContain('default.');
  });
});

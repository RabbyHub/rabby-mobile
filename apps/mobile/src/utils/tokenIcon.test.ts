import { getTokenIcon, SYMBOL_MAP } from './tokenIcon';

// Jest resolves bundled images to `{ testUri }`, which has no `uri`.
jest.mock('react-native', () => ({
  Image: {
    resolveAssetSource: (asset: { testUri: string }) => ({
      uri: asset.testUri,
    }),
  },
}));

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

  it.each(['PT-sUSDE-7MAY2026', 'PT sUSDe July', 'ptsusde'])(
    'uses the PT icon of the underlying for %s',
    symbol => {
      expect(getTokenIcon(symbol)).toContain('token-pt-susde.png');
    },
  );

  it('uses the underlying icon when a PT has no icon of its own', () => {
    expect(getTokenIcon('PT-USDG-25FEB2027')).toBe(getTokenIcon('USDG'));
    expect(getTokenIcon('PT-srUSDe-22OCT2026')).toBe(getTokenIcon('srUSDe'));
  });

  it('falls back to the default icon for an unknown PT underlying', () => {
    expect(getTokenIcon('PT-UNKNOWN-1JAN2030')).toContain('default.');
  });
});

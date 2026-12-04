import { resolvePerpsMarketWarning } from './perpsMarketWarning';

describe('Perps market warning', () => {
  it.each([
    [undefined, null],
    [null, null],
    ['', null],
    [' ', null],
    ['invalid', null],
    ['NaN', null],
    ['Infinity', null],
    ['-1', null],
    ['0', null],
    ['0.0000', null],
    ['0.01', 'lowVolume'],
    ['49999.9999999999999999', 'lowVolume'],
    ['50000', null],
    ['50000.01', null],
  ])('resolves live volume %s to %s', (dayNtlVlm, expected) => {
    expect(resolvePerpsMarketWarning({ hasPermission: true, dayNtlVlm })).toBe(
      expected,
    );
  });

  it.each([undefined, '0', '100', '50000'])(
    'prioritizes the region restriction with volume %s',
    dayNtlVlm => {
      expect(
        resolvePerpsMarketWarning({ hasPermission: false, dayNtlVlm }),
      ).toBe('region');
    },
  );
});

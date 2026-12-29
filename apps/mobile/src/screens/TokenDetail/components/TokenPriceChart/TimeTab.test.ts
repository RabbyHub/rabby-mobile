jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: require('react-native').TouchableOpacity,
}));

import { REAL_TIME_TAB_LIST, TIME_TAB_LIST } from './TimeTab';

describe('TokenPriceChart TimeTab', () => {
  it('initializes TIME_TAB_LIST with UTC timestamps without pre-loading @/utils/time', () => {
    expect(TIME_TAB_LIST.map(item => item.key)).toEqual([
      '24h',
      '1W',
      '1M',
      '1Y',
    ]);
    expect(REAL_TIME_TAB_LIST).toEqual(['24h', '1W']);

    const [dayStart, dayEnd] = TIME_TAB_LIST[0].value;
    expect(dayStart).toBe(0);
    expect(typeof dayEnd).toBe('number');
    expect(dayEnd % 86400).toBe(0);

    for (const item of TIME_TAB_LIST.slice(1)) {
      const [start, end] = item.value;
      expect(typeof start).toBe('number');
      expect(typeof end).toBe('number');
      expect(start % 86400).toBe(0);
      expect(end % 86400).toBe(0);
      expect(start).toBeLessThan(end);
    }
  });
});

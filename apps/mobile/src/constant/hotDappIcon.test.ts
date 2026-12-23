import hotDappList from './hot-dapp.json';
import { getHotDappIcon } from './hotDappIcon';

jest.mock('react-native', () => ({
  Image: { resolveAssetSource: () => ({ uri: 'bundled-asset' }) },
}));

describe('hotDappIcon', () => {
  it('has an icon for every hot dapp', () => {
    const missing = hotDappList
      .filter(item => !getHotDappIcon(item.origin))
      .map(item => item.origin);

    expect(missing).toEqual([]);
  });

  it('returns undefined for an unknown origin', () => {
    expect(getHotDappIcon('https://unknown.example')).toBeUndefined();
  });
});

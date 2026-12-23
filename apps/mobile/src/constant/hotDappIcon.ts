import { Image, ImageSourcePropType } from 'react-native';

import hotDappList from './hot-dapp.json';

const BUNDLED_ICONS: Record<string, ImageSourcePropType> = {
  'https://xstocks.fi': require('@/assets2024/images/hotDapp/xstocks.png'),
  'https://midas.app': require('@/assets2024/images/hotDapp/midas.png'),
  'https://app.pendle.finance': require('@/assets2024/images/hotDapp/pendle.png'),
  'https://www.curve.finance': require('@/assets2024/images/hotDapp/curve.png'),
  'https://spark.fi': require('@/assets2024/images/hotDapp/spark.png'),
  'https://ethena.fi': require('@/assets2024/images/hotDapp/ethena.png'),
  'https://vfat.io': require('@/assets2024/images/hotDapp/vfat.png'),
  'https://stargate.finance': require('@/assets2024/images/hotDapp/stargate.png'),
  'https://relay.link': require('@/assets2024/images/hotDapp/relay.png'),
  'https://polymarket.com': require('@/assets2024/images/hotDapp/polymarket.png'),
  'https://kalshi.com': require('@/assets2024/images/hotDapp/kalshi.png'),
  'https://www.opinion.trade': require('@/assets2024/images/hotDapp/opinion.png'),
  'https://probable.markets': require('@/assets2024/images/hotDapp/probable.png'),
  'https://standx.com': require('@/assets2024/images/hotDapp/standx.png'),
  'https://app.uniswap.org': require('@/assets2024/images/hotDapp/uniswap.png'),
  'https://lfj.gg': require('@/assets2024/images/hotDapp/lfj.png'),
  'https://matcha.xyz': require('@/assets2024/images/hotDapp/matcha.png'),
  'https://oku.trade': require('@/assets2024/images/hotDapp/oku.png'),
  'https://app.openocean.finance': require('@/assets2024/images/hotDapp/openocean.png'),
  'https://app.fly.trade': require('@/assets2024/images/hotDapp/fly.png'),
  'https://blur.io': require('@/assets2024/images/hotDapp/blur.png'),
};

const hotDappIconMap = new Map(
  hotDappList.map(item => {
    const bundledIcon = BUNDLED_ICONS[item.origin];

    return [
      item.origin,
      bundledIcon ? Image.resolveAssetSource(bundledIcon).uri : item.logo,
    ] as const;
  }),
);

/**
 * For display only. Never store the returned uri: bundled asset uris change
 * between app installs and updates.
 */
export const getHotDappIcon = (origin: string) => hotDappIconMap.get(origin);

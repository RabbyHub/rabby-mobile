import { Platform } from 'react-native';
import RNFS from '@rabby-wallet/react-native-fs';

export const APP_DB_PREFIX = 'rabby_';

export const ORM_TABLE_NAMES = {
  account_info: 'account_info',

  cache_buy_order: 'cache_buy_order',
  cache_balance: 'cache_balance',
  cache_cex: 'cache_cex',

  cache_tokenitem_legacy: 'cache_tokenitem',
  cache_tokenitem: 'cache_tokenitem_20260816',
  cache_nftitem_legacy: 'cache_nftitem',
  cache_nftitem: 'cache_nftitem_20260813',
  cache_historyitem: 'cache_historyitem',
  cache_local_historyitem: 'cache_local_historyitem',

  cache_portocolitem: 'cache_portocolitem',
  cache_appchain: 'cache_appchain',

  projection_snapshot: 'projection_snapshot',
  projection_item: 'projection_item',
  projection_group_item: 'projection_group_item',
} as const;

export function getRabbyAppDbName(purpose?: 'share') {
  // return `rabby-app-${APP_VERSIONS.fromJs}_${APP_VERSIONS.buildNumber}.db`;
  switch (purpose) {
    default: {
      return 'rabby-app.db';
    }
    case 'share': {
      return 'rabby-app.share.db';
    }
  }
}

export function getRabbyAppDbDir() {
  try {
    return Platform.OS === 'android'
      ? // ? [`/data/data/${APPLICATION_ID}/databases`].join('/')
        [
          RNFS.DocumentDirectoryPath.replace(/\/files\/?/, ''),
          'databases',
        ].join('/')
      : [RNFS.LibraryDirectoryPath, 'LocalDatabase'].join('/');
  } catch (error) {
    console.error(error);

    return null;
  }
}

export function getRabbyAppDbPath() {
  return [getRabbyAppDbDir(), getRabbyAppDbName()].join('/');
}

// if (__DEV__) {
//   console.debug('getRabbyAppDbPath()', getRabbyAppDbPath());
// }

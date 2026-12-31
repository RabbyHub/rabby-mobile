import { stringUtils } from '@rabby-wallet/base-utils';
import { makeJsEEClass } from '@/core/utils/makeJsEEClass';

type RemoteBizCommonBase = {
  bizVersion: 'v20260122';
  // "bizJson": "{\n  \"chainServerId\": \"polygon\",\n  \"txHash\": \"0xd146ff8dc12c5ef00e702e613ffc61dfc2836d37cec2aa3a4db7bb8d3db12409\"\n}",
  bizJson: string;
  // "_jsonTime": "{\"timestamp\":1769514273932,\"seconds\":1769514273}",
  _jsonTime: string;
  imageUrl?: string;
  title?: string;
  body?: string;
  // "_jsonPushAbout": "{\"iosPushType\":\"alert\",\"iosPushTarget\":\"all\",\"iosTopic\":\"com.debank.rabby-mobile-debug\"}",
  _jsonPushAbout: string;

  /** ios only properties */
  notificationId?: string;
  remote?: boolean;
};
/** Both open the market of `coin`; `perps_position` also names its account. */
export type PerpsNotificationBizType = 'perps_position' | 'perps_market';

export type PerpsNotificationTarget = {
  bizType: PerpsNotificationBizType;
  /** `perps_position` only: the address the order or position belongs to. */
  ownerAddress?: string;
  /** Full Hyperliquid market name, e.g. `BTC` or `xyz:NVDA`. */
  coin?: string;
};

export type NotificationBizData = RemoteBizCommonBase & {
  bizType?: 'transaction_created' | PerpsNotificationBizType;
};

export type ParsedBizData = {
  _parseSuccess: boolean;
  bizVersion: RemoteBizCommonBase['bizVersion'];
  sendTime?: number;
} & {
  bizType?: 'transaction_created' | PerpsNotificationBizType;
  txInfo?: {
    ownerAddress?: string;
    chainServerId?: string;
    txHash?: string;
  };
  perpsInfo?: Omit<PerpsNotificationTarget, 'bizType'>;
};

export type NotificationEventBusListeners = {
  onNotificationHostChanged: () => void;
  onPermissionRestored: () => void;
  onParsedReceivedData: (ctx: {
    parsedData: ParsedBizData;
    iosFromLaunch?: boolean;
  }) => void;
};
const { EventEmitter: NotificationEE } =
  makeJsEEClass<NotificationEventBusListeners>();
export const notificationEvents = new NotificationEE();

export function parseRemoteData(input?: Partial<NotificationBizData> | null) {
  const result: ParsedBizData = {
    _parseSuccess: false,
    bizVersion: 'v20260122',
  };
  if (!input) return result;
  if (input?.bizVersion !== 'v20260122') {
    console.warn('Unsupported bizVersion:', input.bizVersion);
  }

  const _jsonTime = stringUtils.safeParseJSON<{ timestamp: number }>(
    input?._jsonTime || '{}',
  );
  if (_jsonTime?.timestamp) {
    result.sendTime = _jsonTime.timestamp;
  }

  if (input.bizType === 'transaction_created') {
    const bizJson = stringUtils.safeParseJSON<{
      ownerAddress: string;
      chainServerId: string;
      txHash: string;
    }>(input?.bizJson || '{}');
    if (bizJson?.chainServerId && bizJson?.txHash) {
    }
    result.bizType = 'transaction_created';
    result.txInfo = result.txInfo || {};
    if (bizJson?.ownerAddress) {
      result.txInfo.ownerAddress = bizJson.ownerAddress;
    }
    if (bizJson?.chainServerId) {
      result.txInfo.chainServerId = bizJson.chainServerId;
    }
    if (bizJson?.txHash) {
      result.txInfo.txHash = bizJson.txHash;
    }
  }

  if (input.bizType === 'perps_position' || input.bizType === 'perps_market') {
    const bizJson = stringUtils.safeParseJSON<{
      ownerAddress?: unknown;
      coin?: unknown;
    }>(input?.bizJson || '{}');
    const readText = (value: unknown) =>
      (typeof value === 'string' && value.trim()) || undefined;
    result.bizType = input.bizType;
    result.perpsInfo = {
      ownerAddress: readText(bizJson?.ownerAddress),
      coin: readText(bizJson?.coin),
    };
  }

  result._parseSuccess = true;

  return result;
}

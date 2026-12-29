import messaging from '@react-native-firebase/messaging';
import PushNotificationIOS from '@react-native-community/push-notification-ios';
import { AppState, Platform, PushNotification } from 'react-native';

import { sleep } from '@/utils/async';
import { IS_IOS } from '../native/utils';
import { zMutativeByMMKV } from '../storage/mmkv';
import { HeartbeatResponse, notificationOpenapi } from './openapi';
import { perfEvents } from '../utils/perf';
import { accountEvents } from '../apis/account';
import {
  checkIfEnabledNotificationWithPermission,
  iosCheckPermission,
} from './switch';
import { useShallow } from 'zustand/shallow';
import { zCreate, zMutative } from '../utils/reexports';
import { notificationEvents, parseRemoteData } from './data';
import { getTopMyAccountsOnNotifications } from './utils';
import { makeAvoidParallelAsyncFunc } from '../utils/concurrency';
import { APP_MMKV_KEYS } from '../storage/mmkvConstants';
import { APP_FEATURE_SWITCH } from '@/constant';
import { isKeyringUnlockedSnapshot } from '@/core/serviceApi/keyring';

const iosPush = {
  token: '',
  error: null as null | { message: string; code: number; details: any },
};

// const notificationMemStore = zCreate(
//   zMutative<{
//     pushToken: string;
//   }>(() => {
//     return {
//       pushToken: '',
//     }
//   })
// )

const notificationStore = zMutativeByMMKV(APP_MMKV_KEYS.NOTIFICATION, {
  pushToken: '',
  // deviceId: ensureDeviceUUID(),
});

export function useNotificationStore() {
  const { pushToken } = notificationStore(
    useShallow(s => ({
      pushToken: s.pushToken,
    })),
  );

  return { pushToken };
}

let iosTokenReady: Promise<string> | null = null;
const getIosTokenReady = () => {
  if (!iosTokenReady) {
    iosTokenReady = new Promise<string>((resolve, reject) => {
      if (IS_IOS) {
        PushNotificationIOS.addEventListener('register', deviceToken => {
          PushNotificationIOS.removeEventListener('register');

          console.debug('[iosTokenReady] iOS APNs device token:', deviceToken);
          iosPush.token = deviceToken;
          iosPush.error = null;
          resolve(deviceToken);
        });

        PushNotificationIOS.addEventListener('registrationError', error => {
          PushNotificationIOS.removeEventListener('registrationError');

          console.error('[iosTokenReady] iOS APNs registration error:', error);
          iosPush.error = error;
          iosPush.token = '';
          reject(error);
        });
      } else {
        resolve('');
      }
    });
  }

  return iosTokenReady;
};

/**
 * APNs registration is started natively at launch, usually before this module
 * subscribes to the one-shot `register` event. Read the token Firebase already
 * holds first, and only wait for the event when registration is still pending.
 */
const getIosPushToken = async () => {
  const tokenFromEvent = getIosTokenReady();
  // the event may still report a failure after the token below was returned
  tokenFromEvent.catch(() => undefined);

  const apnsToken = await messaging()
    .getAPNSToken()
    .catch(() => null);
  // keep the lowercase hex format of the `register` event payload
  if (apnsToken) return apnsToken.toLowerCase();

  return tokenFromEvent;
};

export const registerForPushNotifications = async () => {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    notificationStore.setState(prev => {
      prev.pushToken = '';
    });

    return {
      pushToken: '',
    };
  }

  let pushToken = '';

  if (Platform.OS === 'ios') {
    pushToken = await getIosPushToken();
    const authStatus = await iosCheckPermission();
    const enabled = authStatus?.alert ?? false;
    if (!enabled) {
      console.warn('Push notifications disabled by user');
    }
  } else {
    // Android: 使用 FCM
    await Promise.race([
      messaging()
        .getToken()
        .then(token => {
          pushToken = token;
        }),
      sleep(3000).then(() => {
        if (pushToken) return;
        throw new Error('FCM getToken timeout');
      }),
    ]);
  }

  notificationStore.setState(prev => {
    prev.pushToken = pushToken;
  });

  return {
    pushToken: pushToken || '',
  };
};

const IOS_LAUNCH_TAP_REPEAT_MS = 5000;

export const startSubscribePushNotifications = async () => {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    return;
  }

  if (IS_IOS) {
    type IosNotification = Awaited<
      ReturnType<typeof PushNotificationIOS.getInitialNotification>
    >;
    const readTap = (notification: IosNotification) => {
      const data = notification?.getData();
      return data?.userInteraction === 1 ? data : null;
    };
    const tapKey = (notification: IosNotification) => {
      const data = readTap(notification);
      return data ? `${data.bizType}|${data.bizJson}|${data._jsonTime}` : null;
    };
    const publishTap = (notification: IosNotification) => {
      const data = readTap(notification);
      if (!data) return;

      const parsed = parseRemoteData(data);
      parsed._parseSuccess &&
        notificationEvents.emit('onParsedReceivedData', {
          parsedData: parsed,
        });
      console.debug('[notifications][local] parsed:', parsed);
    };

    // A tap that cold-starts the app is only readable as the launch
    // notification: its native event fires before this listener exists.
    const subscribedAt = Date.now();
    const launchTapKey = PushNotificationIOS.getInitialNotification()
      .then(notification => {
        publishTap(notification);
        return tapKey(notification);
      })
      .catch(error => {
        console.error('[notifications] launch notification failed', error);
        return null;
      });
    let launchTapMayRepeat = true;

    PushNotificationIOS.addEventListener(
      'localNotification',
      async notification => {
        // Should that launch tap still arrive as an event, it is the first
        // one, right after subscribing. It was published above already.
        if (launchTapMayRepeat) {
          launchTapMayRepeat = false;
          const key = tapKey(notification);
          const justSubscribed =
            Date.now() - subscribedAt < IOS_LAUNCH_TAP_REPEAT_MS;
          if (key && justSubscribed && key === (await launchTapKey)) return;
        }

        publishTap(notification);
      },
    );

    // PushNotificationIOS.addEventListener('notification', async notification => {
    //   // const intialNotification = await PushNotificationIOS.getInitialNotification();
    //   const intialNotification = await intialNotificationPromise;
    //     const isUserTapped =
    //       intialNotification?.getData().userInteraction === 1;
    //   const iosFromLaunch = !intialNotification
    //     ? false
    //     : isUserTapped;
    //   console.debug(
    //     '[notifications] Received foreground APNs notification:',
    //     notification,
    //     intialNotification,
    //   );
    //   const isBackground =
    //     AppState.isAvailable && AppState.currentState === 'background';
    //   const canProcess =
    //     (iosFromLaunch && !initialNotificationConsumed) || isBackground;
    //   if (!canProcess) return;
    //   if (iosFromLaunch && !initialNotificationConsumed) {
    //     initialNotificationConsumed = true;
    //   }

    //   const parsed = parseRemoteData(notification.getData());
    //   parsed._parseSuccess &&
    //     notificationEvents.emit('onParsedReceivedData', {
    //       parsedData: parsed,
    //       iosFromLaunch,
    //     });
    //   console.debug('[notifications] parsed:', parsed);
    //   // notification.finish(PushNotificationIOS.FetchResult.NoData);
    // });
  } else {
    messaging()
      .getInitialNotification()
      .then(remoteMessage => {
        console.debug(
          '[notifications] messaging().getInitialNotification():: remoteMessage:',
          remoteMessage,
        );
        if (!remoteMessage) return;

        // TODO: need test on real device? or maybe simulator also works
        const parsed = parseRemoteData(remoteMessage.data);
        parsed._parseSuccess &&
          notificationEvents.emit('onParsedReceivedData', {
            parsedData: parsed,
          });
        console.debug('[notifications] parsed:', parsed);
      });
    messaging().onMessage(async remoteMessage => {
      console.debug('[notifications] Received foreground FCM:', remoteMessage);

      // const parsed = parseRemoteData(remoteMessage.data);
      // parsed._parseSuccess && notificationEvents.emit('onParsedReceivedData', {
      //   parsedData: parsed,
      // });
      // console.debug('[notifications] parsed:', parsed);
    });
    messaging().onNotificationOpenedApp(async remoteMessage => {
      console.debug('[notifications] Received background FCM:', remoteMessage);

      const parsed = parseRemoteData(remoteMessage.data);
      parsed._parseSuccess &&
        notificationEvents.emit('onParsedReceivedData', {
          parsedData: parsed,
        });
      console.debug('[notifications] parsed:', parsed);
    });
  }
};

type HeartbeatLogItem = HeartbeatResponse & {
  expireTime: number;
};
const devLogsStore = zCreate(
  zMutative(() => {
    return {
      heartbeatResps: [] as HeartbeatLogItem[],
    };
  }),
);
export function useNotificationDevLogsStore() {
  const heartbeatResps = devLogsStore(s => s.heartbeatResps);

  return { heartbeatResps };
}

function onHeartbeatResponse(resp: HeartbeatResponse) {
  // limit recent 20 records
  devLogsStore.setState(prev => {
    const heartbeatList = prev.heartbeatResps;
    const item = {
      ...resp,
      expireTime: Date.now() + resp.ttl * 1000,
    };

    heartbeatList.unshift(item);

    prev.heartbeatResps = heartbeatList.slice(0, 20);
  });
}

const CONNECT_DURATION_MS = __DEV__ ? 5 * 1000 : 30 * 1000;

const syncDeviceActiveStatus = async (appEnabled?: boolean) => {
  const { enabled } = await checkIfEnabledNotificationWithPermission(
    appEnabled,
  );
  return notificationOpenapi.setDeviceActiveStatus({
    isActive: enabled,
  });
};

export async function startConnectPushServerInterval() {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    return;
  }

  syncDeviceActiveStatus();
  perfEvents.subscribe('PREFERENCE_UPDATED', ctx => {
    switch (ctx.key) {
      case 'enabledTransactionNofification': {
        syncDeviceActiveStatus(ctx.value as boolean);
        break;
      }
    }
  });

  const requestHeartbeat = makeAvoidParallelAsyncFunc(async () => {
    if (AppState.isAvailable && AppState.currentState !== 'active') return;
    notificationOpenapi.heartbeat().then(onHeartbeatResponse);
  });

  requestHeartbeat();
  setInterval(async () => {
    if (AppState.isAvailable && AppState.currentState !== 'active') return;
    await requestHeartbeat();
  }, CONNECT_DURATION_MS);

  AppState.addEventListener('change', state => {
    if (state === 'active') {
      requestHeartbeat();
    }
  });
}

export const requestBindDevice = async (pushToken: string) => {
  // Binding uploads the wallet addresses together with the push token, so it
  // waits until the user has turned notifications on and granted permission.
  if (
    !APP_FEATURE_SWITCH.transactionNotification ||
    !(await checkIfEnabledNotificationWithPermission()).enabled
  ) {
    return {
      success: false,
      device_id: '',
      total: 0,
      added: 0,
      removed: 0,
    };
  }

  return notificationOpenapi.bindDevice({
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    pushToken,
    userAddrs: await getTopMyAccountsOnNotifications().then(
      acc => acc.top100Addresses,
    ),
  });
};

export async function startBindPushServerOnDemand(pushToken: string) {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    return;
  }

  perfEvents.on('POST_UNLOCK_UI_READY', () => {
    requestBindDevice(pushToken);
  });

  accountEvents.addListener('ACCOUNT_ADDED', () =>
    requestBindDevice(pushToken),
  );
  accountEvents.addListener('ACCOUNT_REMOVED', () =>
    requestBindDevice(pushToken),
  );

  // Opting in is the first moment the device may be bound, so bind right away
  // and report the active status again once the device record exists.
  perfEvents.subscribe('PREFERENCE_UPDATED', ctx => {
    if (ctx.key !== 'enabledTransactionNofification' || !ctx.value) return;

    requestBindDevice(pushToken)
      .then(() => syncDeviceActiveStatus(true))
      .catch(console.error);
  });

  // This starts after Home, so the unlock that triggers the first bind has
  // usually happened already.
  if (isKeyringUnlockedSnapshot()) {
    requestBindDevice(pushToken).catch(console.error);
  }
}

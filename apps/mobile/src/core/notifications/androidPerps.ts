import notifee, {
  AndroidImportance,
  EventType,
  type Event,
  type Notification,
} from '@notifee/react-native';
import messaging, {
  type FirebaseMessagingTypes,
} from '@react-native-firebase/messaging';
import { AppState } from 'react-native';

import { notificationEvents, parseRemoteData } from './data';
import { checkIfEnabledNotificationWithPermission } from './switch';

const CHANNEL_ID = 'perps';

const readText = (value: unknown) =>
  typeof value === 'string' ? value.trim() || undefined : undefined;

async function displayPerpsNotification({
  messageId,
  data,
  notification,
}: FirebaseMessagingTypes.RemoteMessage) {
  if (data?.bizType !== 'perps_position' && data?.bizType !== 'perps_market') {
    return;
  }
  const title = readText(notification?.title) ?? readText(data.title);
  const body = readText(notification?.body) ?? readText(data.body);
  if (!title && !body) {
    return;
  }
  if (!(await checkIfEnabledNotificationWithPermission()).enabled) {
    return;
  }

  const channelId = await notifee.createChannel({
    id: CHANNEL_ID,
    name: 'Perps',
    importance: AndroidImportance.HIGH,
    sound: 'default',
  });
  await notifee.displayNotification({
    ...(messageId && { id: messageId }),
    title,
    body,
    data,
    android: {
      channelId,
      importance: AndroidImportance.HIGH,
      pressAction: { id: 'default' },
    },
  });
}

function publishTap(notification?: Notification) {
  if (notification?.android?.channelId !== CHANNEL_ID) {
    return;
  }
  const parsedData = parseRemoteData(notification.data);
  if (!parsedData.perpsInfo) {
    return;
  }
  const publish = () =>
    notificationEvents.emit('onParsedReceivedData', { parsedData });
  if (AppState.currentState === 'active') {
    publish();
    return;
  }
  // A background press can arrive before the activity resumes.
  const subscription = AppState.addEventListener('change', state => {
    if (state === 'active') {
      subscription.remove();
      publish();
    }
  });
}

export function subscribeAndroidPerpsNotifications() {
  // Only the launch tap can also arrive through getInitialNotification.
  const launchId = notifee.getInitialNotification().then(
    initial => {
      publishTap(initial?.notification);
      return initial?.notification.id;
    },
    () =>
      console.warn('[notifications] Failed to read initial Perps notification'),
  );
  const handleEvent = async ({ type, detail }: Event) => {
    if (
      type === EventType.PRESS &&
      detail.notification?.id !== (await launchId)
    ) {
      publishTap(detail.notification);
    }
  };
  notifee.onForegroundEvent(handleEvent);
  notifee.onBackgroundEvent(handleEvent);

  messaging().onMessage(message =>
    displayPerpsNotification(message).catch(() => {
      console.warn('[notifications] Failed to display Perps notification');
    }),
  );
}

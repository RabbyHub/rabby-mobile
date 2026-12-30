import notifee, { EventType } from '@notifee/react-native';
import messaging from '@react-native-firebase/messaging';
import { AppState } from 'react-native';

import { subscribeAndroidPerpsNotifications } from './androidPerps';
import { notificationEvents } from './data';
import { checkIfEnabledNotificationWithPermission } from './switch';

jest.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: jest.fn() },
}));

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  AndroidImportance: { HIGH: 4 },
  EventType: { PRESS: 1, DELIVERED: 3 },
  default: {
    createChannel: jest.fn(async channel => channel.id),
    displayNotification: jest.fn(),
    getInitialNotification: jest.fn(async () => null),
    onForegroundEvent: jest.fn(),
    onBackgroundEvent: jest.fn(),
  },
}));
jest.mock('@react-native-firebase/messaging', () => {
  const instance = { onMessage: jest.fn() };
  return () => instance;
});
jest.mock('./switch', () => ({
  checkIfEnabledNotificationWithPermission: jest.fn(async () => ({
    enabled: true,
  })),
}));

const data = {
  bizType: 'perps_market',
  bizVersion: 'v20260122',
  bizJson: '{"coin":"BTC"}',
};
const onTap = jest.fn();
const receive = () => jest.mocked(messaging().onMessage).mock.calls[0][0];

beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  notificationEvents.on('onParsedReceivedData', onTap);
});
afterEach(() => {
  notificationEvents.off('onParsedReceivedData', onTap);
});

it('displays a foreground market alert and opens it only on press', async () => {
  subscribeAndroidPerpsNotifications();
  await receive()({
    messageId: 'market',
    data,
    notification: { title: 'BTC', body: 'Price alert' },
  });
  const notification = jest.mocked(notifee.displayNotification).mock
    .calls[0][0];
  expect(notification).toMatchObject({
    id: 'market',
    title: 'BTC',
    body: 'Price alert',
    data,
    android: { channelId: 'perps', pressAction: { id: 'default' } },
  });
  const handle = jest.mocked(notifee.onForegroundEvent).mock.calls[0][0];
  handle({ type: EventType.DELIVERED, detail: { notification } });
  expect(onTap).not.toHaveBeenCalled();
  await handle({ type: EventType.PRESS, detail: { notification } });
  expect(onTap.mock.calls[0][0].parsedData.perpsInfo).toEqual({ coin: 'BTC' });
  expect(AppState.addEventListener).not.toHaveBeenCalled();
});

it('defers a background press until active and removes the listener', async () => {
  AppState.currentState = 'background';
  const remove = jest.fn();
  const listen = jest.mocked(AppState.addEventListener);
  listen.mockReturnValueOnce({ remove });
  subscribeAndroidPerpsNotifications();
  await jest.mocked(notifee.onBackgroundEvent).mock.calls[0][0]({
    type: EventType.PRESS,
    detail: {
      notification: { id: 'market', data, android: { channelId: 'perps' } },
    },
  });
  const resume = listen.mock.calls[0][1];
  resume('background');
  expect(onTap).not.toHaveBeenCalled();
  resume('active');
  expect(remove).toHaveBeenCalledTimes(1);
  expect(onTap).toHaveBeenCalledTimes(1);
});

it('uses data text for position alerts and consumes a repeated launch press once', async () => {
  const position = { ...data, bizType: 'perps_position', body: 'Filled' };
  const notification = {
    id: 'order',
    data: position,
    android: { channelId: 'perps' },
  };
  jest.mocked(notifee.getInitialNotification).mockResolvedValueOnce({
    notification,
    pressAction: { id: 'default' },
  });
  subscribeAndroidPerpsNotifications();
  await receive()({ data: position });
  expect(notifee.displayNotification).toHaveBeenCalledWith(
    expect.objectContaining({ body: 'Filled' }),
  );
  expect(onTap).toHaveBeenCalledTimes(1);
  await jest.mocked(notifee.onForegroundEvent).mock.calls[0][0]({
    type: EventType.PRESS,
    detail: { notification: { ...notification, id: 'another-order' } },
  });
  expect(onTap).toHaveBeenCalledTimes(2);
  await jest.mocked(notifee.onBackgroundEvent).mock.calls[0][0]({
    type: EventType.PRESS,
    detail: { notification },
  });
  expect(onTap).toHaveBeenCalledTimes(2);
});

it('skips unrelated, empty and disabled alerts', async () => {
  subscribeAndroidPerpsNotifications();
  await receive()({
    data: { bizType: 'transaction_created', title: 'Transaction' },
  });
  await receive()({ data });
  jest.mocked(checkIfEnabledNotificationWithPermission).mockResolvedValueOnce({
    enabled: false,
    hasPermission: false,
    appEnabled: true,
    iosDisabledDueToForeground: false,
  });
  await receive()({ data: { ...data, title: 'BTC' } });
  expect(notifee.createChannel).not.toHaveBeenCalled();
  expect(notifee.displayNotification).not.toHaveBeenCalled();
});

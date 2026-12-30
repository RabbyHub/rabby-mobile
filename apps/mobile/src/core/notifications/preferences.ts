import { zustandByMMKV } from '../storage/mmkv';
import type { NotificationSettings } from './openapi';

export const notificationPreferences = zustandByMMKV(
  'notificationPreferences',
  {
    firstHomePrompt: 'unseen' as 'unseen' | 'pending' | 'done',
    guideRetryAt: 0,
    awaitingSettings: false,
    androidNotificationBlocked: false,
    productionSettings: null as NotificationSettings | null,
    alphaSettings: null as NotificationSettings | null,
    restore: null as NotificationSettings | null,
    alternateRestore: null as NotificationSettings | null,
  },
);

import { zustandByMMKV } from '../storage/mmkv';
import type { NotificationSettings } from './openapi';

export const notificationPreferences = zustandByMMKV(
  'notificationPreferences',
  {
    firstHomePrompt: 'unseen' as 'unseen' | 'pending' | 'done',
    awaitingSettings: false,
    restore: null as NotificationSettings | null,
  },
);

import { APP_FEATURE_SWITCH } from '@/constant';
import { startCareAppNotificationPermissions } from '@/hooks/appNotification';

export function startSetupRuntimeNotificationBootstrap() {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    return;
  }

  startCareAppNotificationPermissions();
}

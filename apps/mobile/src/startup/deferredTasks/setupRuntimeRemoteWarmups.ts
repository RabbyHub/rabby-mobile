import { APP_FEATURE_SWITCH } from '@/constant';
import { connectPushServerOnBootstrap } from '@/core/notifications';
import { startSubscribeRemoteNotification } from '@/hooks/navigation';
import { startSubscribePerpsNotification } from '@/hooks/perps/navigation/subscribePerpsNotification';
import { startSyncOnlineConfig } from '@/core/config/online';
import { loadVersionInfoOnBootstrap } from '@/hooks/version';
import { loadJavaScriptBeforeContentLoadedOnBoot } from '@/hooks/useBootstrap';
import { autoGoogleSignIfPreviousSignedOnBoot } from '@/hooks/cloudStorage';
import { startSyncDefaultRPCs } from '@/hooks/defaultRPCs';
import { rateModalStartSyncNetworth } from '@/components/RateModal/hooks';
import { trimNoLongerSupportsOnUnlock } from '@/components2024/NoLongerSupports/useNoLongerSupports';

export function startSetupRuntimeRemoteWarmups() {
  if (APP_FEATURE_SWITCH.transactionNotification) {
    // Tap handling comes first: the push listeners report the tap that
    // cold-started the app at once, and the event bus keeps nothing.
    startSubscribeRemoteNotification();
    startSubscribePerpsNotification();
    connectPushServerOnBootstrap();
  }

  startSyncOnlineConfig();
  loadVersionInfoOnBootstrap();
  loadJavaScriptBeforeContentLoadedOnBoot();
  autoGoogleSignIfPreviousSignedOnBoot();
  startSyncDefaultRPCs();
  rateModalStartSyncNetworth();
  trimNoLongerSupportsOnUnlock();
}

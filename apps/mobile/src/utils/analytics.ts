import firebaseAnalytics from '@react-native-firebase/analytics';
import { trackMixpanelEvent } from '@/utils/mixpanel';
import { canTrackUserBehavior } from '@/utils/trackingOptOut';

const firebaseAnalyticsClient = firebaseAnalytics();

export const syncFirebaseAnalyticsCollectionWithOptOut = async () => {
  try {
    await firebaseAnalyticsClient.setAnalyticsCollectionEnabled(
      canTrackUserBehavior(),
    );
  } catch (error) {
    console.error('setAnalyticsCollectionEnabled Error', error);
  }
};

void syncFirebaseAnalyticsCollectionWithOptOut();

/**
 * GA only keeps page views (screen_view); UV comes from GA's automatic
 * session/user metrics. Custom events go to Mixpanel (`@/utils/mixpanel`),
 * which also receives every screen view.
 */
export const analytics = {
  logScreenView: async (
    ...args: Parameters<typeof firebaseAnalyticsClient.logScreenView>
  ) => {
    if (!canTrackUserBehavior()) {
      return;
    }
    const screenName = args[0]?.screen_name;
    if (screenName) {
      trackMixpanelEvent('screen_viewed', { screen_name: screenName });
    }
    return firebaseAnalyticsClient.logScreenView(...args);
  },
};

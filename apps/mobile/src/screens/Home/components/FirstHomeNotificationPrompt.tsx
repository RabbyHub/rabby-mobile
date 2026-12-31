import React, { useEffect, useState } from 'react';
import {
  AppState,
  Image,
  Modal,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  SlideInDown,
  Keyframe,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { toast } from '@/components2024/Toast';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { IS_ANDROID } from '@/core/native/utils';
import { notificationPreferences } from '@/core/notifications/preferences';
import { checkNotificationPermission } from '@/core/notifications/switch';
import { getPreferenceSnapshot } from '@/core/serviceApi/preference';
import DeviceUtils from '@/core/utils/device';
import { refreshNotificationSettings } from '@/hooks/appNotification';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import {
  hasVisibleBlockingModal,
  MODAL_GATE_IDS,
  useRegisterBlockingModal,
  useVisibleBlockingModalIds,
} from '@/utils/modalGate';
import { apisHomeTabIndex, HomeTabName } from '@/hooks/navigation';
import { useValueFromSharedValue } from '@/hooks/reanimated';
import { homeDrawerAnimateMutable } from '../hooks/useHomeDrawerAnimate';

import { nextGuideState } from './notificationGuideTiming';

const orderAnimation = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -108 }, { scale: 1.1 }] },
  40: { opacity: 1, transform: [{ translateY: -48 }, { scale: 1.1 }] },
  47: { opacity: 1, transform: [{ translateY: -48 }, { scale: 1.1 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
})
  .delay(100)
  .duration(750);
const marketAnimation = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -80 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }] },
})
  .delay(450)
  .duration(400);

export default function FirstHomeNotificationPrompt() {
  const [visible, setVisible] = useState(false);
  const pending = notificationPreferences(s => s.firstHomePrompt === 'pending');
  if (visible) return <NotificationGuide close={() => setVisible(false)} />;
  return pending ? <RequestWhenReady showGuide={setVisible} /> : null;
}

function RequestWhenReady({
  showGuide,
}: {
  showGuide: (visible: boolean) => void;
}) {
  const focused = useIsFocused();
  const blocked = useVisibleBlockingModalIds().length > 0;
  const expanded = useValueFromSharedValue(homeDrawerAnimateMutable.isExpanded);
  const tab = useValueFromSharedValue(apisHomeTabIndex.svTabName);
  useEffect(() => {
    if (!focused || blocked || expanded || tab !== HomeTabName.overview) return;
    let cancelled = false;
    const show = async () => {
      const { firstHomePrompt, guideRetryAt } =
        notificationPreferences.getState();
      const next = nextGuideState(guideRetryAt, Date.now());
      if (
        !next ||
        firstHomePrompt !== 'pending' ||
        AppState.currentState !== 'active'
      )
        return;
      const enabled = await checkNotificationPermission();
      if (
        cancelled ||
        hasVisibleBlockingModal() ||
        AppState.currentState !== 'active' ||
        notificationPreferences.getState().firstHomePrompt !== 'pending' ||
        notificationPreferences.getState().guideRetryAt !== guideRetryAt
      )
        return;
      if (enabled) {
        notificationPreferences.setState({ firstHomePrompt: 'done' });
        if (
          IS_ANDROID &&
          !DeviceUtils.isGteAndroid(13) &&
          guideRetryAt === 0 &&
          !getPreferenceSnapshot('enabledTransactionNofification')
        ) {
          void refreshNotificationSettings('enable');
        }
        return;
      }
      showGuide(true);
      notificationPreferences.setState(next);
    };
    // Let the initial navigation and any competing Home modals settle.
    const schedule = () => {
      const { guideRetryAt } = notificationPreferences.getState();
      const delay = Math.max(500, guideRetryAt - Date.now());
      return setTimeout(() => void show().catch(() => undefined), delay);
    };
    let timer = schedule();
    const subscription = AppState.addEventListener('change', state => {
      clearTimeout(timer);
      if (state === 'active') timer = schedule();
    });
    return () => {
      cancelled = true;
      subscription.remove();
      clearTimeout(timer);
    };
  }, [focused, blocked, expanded, tab, showGuide]);
  return null;
}

function NotificationGuide({ close }: { close: () => void }) {
  const focused = useIsFocused();
  const { t } = useTranslation();
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { bottom } = useSafeAreaInsets();
  const inset = useSystemColumnInset();
  useRegisterBlockingModal(MODAL_GATE_IDS.notificationGuide, focused);
  if (!focused) return null;
  const turnOn = async () => {
    close();
    notificationPreferences.setState({ firstHomePrompt: 'done' });
    if (await refreshNotificationSettings('firstHome')) {
      toast.success(t('page.setting.push.success'));
    }
  };
  return (
    <Modal transparent visible onRequestClose={close} statusBarTranslucent>
      <Animated.View
        entering={FadeIn.duration(250)}
        style={[
          styles.backdrop,
          { paddingLeft: inset.left, paddingRight: inset.right },
        ]}>
        <Pressable style={styles.dismiss} onPress={close} />
        <Animated.View
          entering={SlideInDown.duration(420)}
          style={[
            styles.sheet,
            { paddingBottom: getBottomButtonBottomOffset(bottom) },
          ]}>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            <LinearGradient
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              colors={[
                isLight ? '#B8C2FF' : '#39467A',
                colors2024['neutral-bg-1'],
              ]}
              style={styles.preview}>
              <View style={styles.handle} />
              <Animated.View
                entering={orderAnimation}
                style={[styles.card, styles.order]}>
                <Image
                  source={require('@/assets2024/images/notification/rabby.png')}
                  style={styles.smallIcon}
                />
                <View style={styles.message}>
                  <View style={styles.row}>
                    <Text
                      numberOfLines={1}
                      style={[styles.headline, styles.small]}>
                      Order filled
                    </Text>
                    <Text style={styles.time}>2m ago</Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.detail, styles.small]}>
                    Buy 0.5 ETH filled at 3,412.6.
                  </Text>
                </View>
              </Animated.View>
              <Animated.View
                entering={marketAnimation}
                style={[styles.card, styles.market]}>
                <Image
                  source={require('@/assets2024/images/notification/rabby.png')}
                  style={styles.icon}
                />
                <View style={styles.message}>
                  <View style={styles.row}>
                    <Text numberOfLines={1} style={styles.headline}>
                      BTC breaks 80,000 USDC
                    </Text>
                    <Text style={styles.time}>now</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.detail}>
                    80,112 USDC, up 2.1% in 24h
                  </Text>
                </View>
              </Animated.View>
            </LinearGradient>
            <View style={styles.body}>
              <Text style={styles.title}>{t('page.setting.push.title')}</Text>
              <Text style={styles.description}>
                {t('page.setting.push.description')}
              </Text>
              <Button
                type="primary"
                height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                title={t('page.setting.push.turnOn')}
                onPress={turnOn}
              />
              <Pressable accessibilityRole="button" onPress={close}>
                <Text style={styles.later}>{t('page.setting.push.later')}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
const getStyle = createGetStyles2024(({ colors2024: c, isLight }) => ({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  dismiss: { flex: 1 },
  sheet: {
    maxHeight: '94%',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    backgroundColor: c['neutral-bg-1'],
  },
  preview: { height: 190, alignItems: 'center' },
  handle: {
    width: 50,
    height: 6,
    borderRadius: 3,
    marginTop: 8,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
  card: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
    borderRadius: 24,
    backgroundColor: isLight ? '#FFFFFF' : c['neutral-bg-2'],
    shadowColor: isLight ? '#394CE6' : '#000000',
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 10,
    elevation: 5,
  },
  order: {
    width: '81%',
    height: 70,
    top: 84,
    paddingTop: 16,
    backgroundColor: isLight ? '#F2F4FF' : '#30364C',
  },
  market: { width: '90%', height: 64, top: 36, elevation: 8 },
  icon: { width: 36, height: 36 },
  smallIcon: { width: 32, height: 32 },
  message: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  headline: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    color: c['neutral-title-1'],
  },
  detail: { fontSize: 15, color: c['neutral-body'] },
  small: { fontSize: 13 },
  time: { fontSize: 12, color: c['neutral-foot'] },
  body: { paddingHorizontal: 20, paddingTop: 26 },
  title: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    textAlign: 'center',
    color: c['neutral-title-1'],
    maxWidth: 255,
    alignSelf: 'center',
  },
  description: {
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
    color: c['neutral-foot'],
    marginTop: 8,
    marginBottom: 24,
    maxWidth: 250,
    alignSelf: 'center',
  },
  later: {
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
    color: c['neutral-foot'],
    paddingVertical: 14,
  },
}));

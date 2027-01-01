import { notificationPreferences } from '@/core/notifications/preferences';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { getDimensionsSnapshot, useWindowDimensions } from '@/core/dimensions';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  interpolate,
} from 'react-native-reanimated';
import Lottie from 'lottie-react-native';

import {
  BOTTOM_BUTTON_GAP,
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  RootNames,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { bindKeyringEvent, keyringServiceApi } from '@/core/serviceApi/keyring';
import { useTheme2024 } from '@/hooks/theme';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { navigateDeprecated } from '@/utils/navigation';
import { Button } from '@/components2024/Button';
import { useMemoizedFn } from 'ahooks';
import { StackActions, useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { createGetStyles2024 } from '@/utils/styles';
import TouchableText from '@/components/Touchable/TouchableText';
import {
  ProcDataType,
  useCreateAddressProc,
  useImportAddressProc,
} from '@/hooks/address/useNewUser';
import { isNonPublicProductionEnv } from '@/constant';
import { resetNavigationTo, useRabbyAppNavigation } from '@/hooks/navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Typography';
import ChevronRightSmallCC from '@/assets/icons/common/chevron-right-small-cc.svg';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import { warmupAccountlessWalletUnlock } from '@/utils/walletUnlock';
import { promptLocalStorageArchiveShare } from '@/utils/promptLocalStorageArchive';
import { useBootSplashEntryReadyOnMount } from '@/components/BootSplash/useBootSplashEntryReadyOnMount';
import { openapi } from '@/core/request';
import { useNewUserWalletCreationStore } from '@/hooks/address/useSetupWallet';
import { preloadNamedComponent } from '@/perfs/preloadComponents';
import {
  runAppEntryPostStartupOnce,
  useScheduleAppEntryPostStartupReady,
} from '@/core/utils/appEntryPostStartupReady';

import StartScreenAnimation from '@/assets2024/animations/start-screen-animation.min.json';
import StartScreenAnimationDark from '@/assets2024/animations/start-screen-animation-dark.min.json';

// Logo images
import logoLight from '@/assets/images/get-started/logo-light.png';
import logoDark from '@/assets/images/get-started/logo-dark.png';

// Lottie animation dimensions
const HERO_ASPECT_RATIO = 452 / 393;
const LOCAL_STORAGE_EXPORT_TAP_COUNT = 20;
const LOCAL_STORAGE_EXPORT_TAP_INTERVAL_MS = 500;

// Hero illustration component using Lottie animation
const HeroIllustration = ({ isLight }: { isLight: boolean }) => {
  const { styles } = useTheme2024({ getStyle });
  const animationCompletedRef = useRef(false);
  const rapidTapRef = useRef({ count: 0, lastTappedAt: 0 });

  const { width: SCREEN_WIDTH } = useWindowDimensions();
  const heroHeight = Math.ceil(SCREEN_WIDTH * HERO_ASPECT_RATIO);

  const handleAnimationTap = useCallback(() => {
    if (!isNonPublicProductionEnv || !animationCompletedRef.current) {
      return;
    }

    const now = Date.now();
    const isRapidTap =
      now - rapidTapRef.current.lastTappedAt <=
      LOCAL_STORAGE_EXPORT_TAP_INTERVAL_MS;
    const count = isRapidTap ? rapidTapRef.current.count + 1 : 1;

    rapidTapRef.current = { count, lastTappedAt: now };

    if (count < LOCAL_STORAGE_EXPORT_TAP_COUNT) {
      return;
    }

    rapidTapRef.current = { count: 0, lastTappedAt: 0 };
    promptLocalStorageArchiveShare();
  }, []);

  return (
    <View style={[styles.heroContainer, { height: heroHeight }]}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={handleAnimationTap}
        disabled={!isNonPublicProductionEnv}>
        <Lottie
          source={isLight ? StartScreenAnimation : StartScreenAnimationDark}
          // Fill whatever height the flex layout can give the hero. On short
          // windows (Duo outer screen) the container shrinks below the natural
          // aspect height; a fixed-height Lottie was clipped from the top and
          // its coins overlapped the Rabby Wallet header.
          style={[styles.heroBackground, { height: '100%' }]}
          loop={false}
          autoPlay
          onAnimationFinish={() => {
            animationCompletedRef.current = true;
          }}
        />
      </TouchableOpacity>
    </View>
  );
};

function NewUserGetStartedScreen() {
  useBootSplashEntryReadyOnMount();
  useScheduleAppEntryPostStartupReady('get-started');

  useEffect(() => {
    return runAppEntryPostStartupOnce(
      'get-started-accountless-unlock-warmup',
      () => {
        void warmupAccountlessWalletUnlock('get_started_post_startup');
      },
      {
        label: 'get_started_accountless_unlock_warmup',
      },
    );
  }, []);

  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const columnInset = useSystemColumnInset();
  const headerTop = useCustomHeaderTop();
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();

  const [getStarted, setGetStarted] = useState<{
    localHasAccounts: boolean;
    processedInit: boolean;
  }>({
    localHasAccounts: false,
    processedInit: false,
  });

  const handleGoToHome = useCallback(async () => {
    if (!getStarted.processedInit) {
      return;
    }

    navigateDeprecated(RootNames.StackRoot, { screen: RootNames.Home });
  }, [getStarted.processedInit]);

  const { startCreateAddressProc, resetCreateAddressProc } =
    useCreateAddressProc();
  const { resetImportAddressProc } = useImportAddressProc();

  useFocusEffect(
    useCallback(() => {
      resetCreateAddressProc();
      resetImportAddressProc();
      useNewUserWalletCreationStore.getState().reset();
      // Warm the lazy SetupWallet screen while the user is still on the
      // welcome page, so the pending success card can paint on the first tap.
      void preloadNamedComponent(RootNames.SetupWallet, { allowInDev: true });
    }, [resetCreateAddressProc, resetImportAddressProc]),
  );

  // A wallet lock or abandoned onboarding flow must drop any in-flight
  // generated-mnemonic preparation (reset() also discards its SecretVault ID).
  useEffect(() => {
    let disposed = false;
    let removeListener: null | (() => void) = null;
    void bindKeyringEvent('lock', () => {
      useNewUserWalletCreationStore.getState().reset();
    }).then(remove => {
      if (disposed) {
        remove();
        return;
      }
      removeListener = remove;
    });
    return () => {
      disposed = true;
      removeListener?.();
    };
  }, []);

  // 用户点击欢迎页按钮时 iOS 系统联网权限弹窗已处理完毕；
  // 此时提前触发 /v1/chain/offline_list 完成 L2 -> L4 Key 换签，覆盖全部 0->1 新装入口且避免直达 Tab 2 时 used_chain_list 429
  const warmupOpenApiKey = useCallback(() => {
    openapi.getOfflineChainList().catch(() => {});
  }, []);

  const handleGoToCreate = useCallback(() => {
    if (!getStarted.processedInit) {
      return;
    }
    warmupOpenApiKey();

    startCreateAddressProc(ProcDataType.Seed, '');
    // The setup screen owns pending progress: unlock and address derivation
    // run in parallel there instead of blocking the navigation transition.
    void useNewUserWalletCreationStore.getState().prepare();
    navigateDeprecated(RootNames.SetupWallet);
  }, [getStarted.processedInit, startCreateAddressProc, warmupOpenApiKey]);

  const handleGoToImport = useCallback(async () => {
    if (!getStarted.processedInit) {
      return;
    }
    warmupOpenApiKey();
    navigateDeprecated(RootNames.SelectImportMethod);
  }, [getStarted.processedInit, warmupOpenApiKey]);

  const handleGoToSyncExtension = useCallback(async () => {
    if (!getStarted.processedInit) {
      return;
    }
    warmupOpenApiKey();

    navigateDeprecated(RootNames.ImportRabbyWallet);
  }, [getStarted.processedInit, warmupOpenApiKey]);

  const initAccounts = useMemoizedFn(async () => {
    setGetStarted(prev => ({ ...prev, processedInit: false }));
    try {
      const accounts = await keyringServiceApi.getAllVisibleAccountsArray();
      setGetStarted(prev => ({ ...prev, localHasAccounts: !!accounts.length }));
      if (
        !accounts.length &&
        notificationPreferences.getState().firstHomePrompt === 'unseen'
      ) {
        notificationPreferences.setState({ firstHomePrompt: 'pending' });
      }
      if (accounts?.length) {
        resetNavigationTo(navigation, 'Home');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setGetStarted(prev => ({ ...prev, processedInit: true }));
    }
  });

  useFocusEffect(
    useCallback(() => {
      initAccounts();
    }, [initAccounts]),
  );

  const { bottom, top } = useSafeAreaInsets();

  const logoOpacity = useSharedValue(0);

  useEffect(() => {
    logoOpacity.value = withTiming(1, {
      duration: 600,
      easing: Easing.bezier(0.7, -0.4, 0.4, 1.4),
    });
  }, [logoOpacity]);

  const logoAnimatedStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
  }));

  const contentProgress = useSharedValue(1);

  useEffect(() => {
    contentProgress.value = 0;
    contentProgress.value = withTiming(1, {
      duration: 600,
      easing: Easing.bezier(0.7, -0.4, 0.4, 1.4),
    });
  }, [contentProgress]);

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(contentProgress.value, [0, 1], [60, 0]),
      },
    ],
  }));

  return (
    <View
      style={[
        styles.screen,
        // The onboarding page has no shared screen container; inset it so the
        // bottom actions stay inside the Duo content area.
        { paddingLeft: columnInset.left, paddingRight: columnInset.right },
      ]}>
      {/* Header with logo - positioned right next to status bar, horizontally centered */}
      <View
        style={[
          styles.logoWrapper,
          {
            top: headerTop + 6,
            left: columnInset.left,
            right: columnInset.right,
          },
        ]}>
        <Animated.Image
          source={isLight ? logoLight : logoDark}
          style={[styles.logoImage, logoAnimatedStyle]}
          resizeMode="contain"
        />
      </View>

      <View style={styles.contentContainer}>
        {/* Hero Illustration - crops from top on short screens */}
        <HeroIllustration isLight={isLight} />

        <Animated.View
          style={[contentAnimatedStyle, { flexShrink: 0, flexGrow: 1 }]}>
          {/* Text Content */}
          <View style={styles.textContent}>
            <Text style={styles.title}>{t('page.getStart.welcomeTitle')}</Text>
            <Text style={styles.subtitle}>{t('global.appDescription')}</Text>
          </View>

          {/* Spacer to push bottom actions to screen bottom */}
          <View style={styles.spacer} />

          {/* Bottom Actions */}
          <View
            style={[
              styles.bottomActions,
              {
                flexShrink: 0,
                paddingBottom: getBottomButtonBottomOffset(bottom),
              },
            ]}>
            {!getStarted.localHasAccounts ? (
              <>
                <TouchableOpacity
                  style={styles.syncLink}
                  disabled={
                    !getStarted.processedInit || getStarted.localHasAccounts
                  }
                  onPress={handleGoToSyncExtension}>
                  <View style={styles.syncLinkContent}>
                    <Text style={styles.syncLinkText}>
                      {t('page.getStart.alreadyUseRabby')}
                    </Text>
                    <ChevronRightSmallCC
                      color={colors2024['neutral-secondary']}
                    />
                  </View>
                </TouchableOpacity>
                <Button
                  type="primary"
                  title={t('page.getStart.createNewAddress')}
                  height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                  titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                  disabled={
                    !getStarted.processedInit || getStarted.localHasAccounts
                  }
                  onPress={handleGoToCreate}
                />
                <Button
                  disabled={
                    !getStarted.processedInit || getStarted.localHasAccounts
                  }
                  type="ghost"
                  title={t('page.getStart.alreadyHaveAddress')}
                  height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                  titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                  onPress={handleGoToImport}
                  buttonStyle={styles.secondaryButton}
                  {...makeTestIDProps(E2E_ID.onboarding.welcomeImportExisting)}
                />
              </>
            ) : (
              <Button
                type="primary"
                title={t('page.getStart.goToHome') || 'Go to Home'}
                height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                disabled={
                  !getStarted.processedInit || !getStarted.localHasAccounts
                }
                onPress={handleGoToHome}
              />
            )}

            {isNonPublicProductionEnv && (
              <TouchableText
                style={[
                  styles.testLink,
                  { color: colors2024['orange-default'] },
                ]}
                disabled={
                  !getStarted.processedInit || getStarted.localHasAccounts
                }
                onPress={() => {
                  navigation.dispatch(
                    StackActions.push(RootNames.StackSettings, {
                      screen: RootNames.Settings,
                      params: {},
                    }),
                  );
                }}>
                {'(Test Only) Enter Settings >'}
              </TouchableText>
            )}
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const getStyle = createGetStyles2024(ctx => ({
  screen: {
    flex: 1,
    backgroundColor: ctx.colors['neutral-card1'],
  },
  logoWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 10,
    alignItems: 'center',
  },
  logoImage: {
    width: 178,
    height: 37,
  },
  contentContainer: {
    flex: 1,
  },
  heroContainer: {
    width: getDimensionsSnapshot('window').width,
    flexShrink: 1,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    marginTop: -20,
  },
  heroBackground: {
    marginLeft: -12,
    width: getDimensionsSnapshot('window').width + 24,
  },
  textContent: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    fontSize: 36,
    textAlign: 'center',
    color: ctx.colors2024['neutral-title-1'],
    paddingTop: 10,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'center',
    color: ctx.colors2024['neutral-secondary'],
  },
  spacer: {
    flex: 1,
    minHeight: 16,
  },
  bottomActions: {
    paddingHorizontal: 20,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    gap: BOTTOM_BUTTON_GAP,
  },
  secondaryButton: {
    backgroundColor: ctx.colors2024['brand-light-1'],
    borderWidth: 0,
  },
  syncLink: {
    marginBottom: 8,
  },
  syncLinkContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  syncLinkText: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 20,
    color: ctx.colors2024['neutral-secondary'],
  },
  testLink: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
}));

export default NewUserGetStartedScreen;

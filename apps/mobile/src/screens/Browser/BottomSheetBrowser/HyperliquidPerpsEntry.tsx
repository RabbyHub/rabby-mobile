import { RcIconJumpCC } from '@/assets/icons/common';
import { Text } from '@/components/Typography';
import { storeApiAccounts } from '@/hooks/account';
import { useEnablePerpsWatchAddress } from '@/hooks/appSettings';
import {
  canBrowserTabOpenExternalUrl,
  useBrowser,
} from '@/hooks/browser/useBrowser';
import { browserPerpsNavigation } from '@/hooks/browser/browserPerpsNavigation';
import {
  navigateToPerpsHome,
  navigateToPreferredPerps,
} from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { useTheme2024 } from '@/hooks/theme';
import { useDapps } from '@/hooks/useDapps';
import { navigationRef, naviPush } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';
import { BlurView } from '@react-native-community/blur';
import { colord } from 'colord';
import { useWindowDimensions } from '@/core/dimensions';
import { IS_ANDROID, IS_IOS } from '@/core/native/utils';
import { RootNames } from '@/constant/layout';
import { TouchableOpacity } from 'react-native-gesture-handler';
import {
  HYPERLIQUID_APP_ORIGIN,
  resolveHyperliquidPerpsAccount,
} from './hyperliquidPerpsAccount';

const PERPS_NAVIGATION = { push: naviPush };
const SOURCE = 'browser-hyperliquid-entry';
// The full-size label, the history entry and the actions capsule only fit side
// by side from about this width.
const COMPACT_BELOW_WIDTH = 390;
// From here up the longest locales only miss the slot by one font size, so they
// may shrink to fit. Narrower windows truncate instead: the new architecture
// ignores `minimumFontScale`, and the label would end up around 7px.
const SHRINK_LABEL_FROM_WIDTH = 350;

export const HyperliquidPerpsEntry = () => {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isCompact = width < COMPACT_BELOW_WIDTH;
  const { activeTabId, setPartialBrowserState } = useBrowser();
  const { dapps } = useDapps();
  const { enablePerpsWatchAddress } = useEnablePerpsWatchAddress();

  const requestRef =
    useRef<ReturnType<typeof browserPerpsNavigation.begin>>(undefined);

  // BrowserHandler unmounts this entry when the browser closes, starts a
  // search, or leaves Hyperliquid. A tab change also cancels pending work.
  useEffect(() => {
    if (!IS_ANDROID) {
      return;
    }
    const cancel = () => {
      requestRef.current?.cancel();
      requestRef.current = undefined;
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        cancel();
      }
    });
    return () => {
      cancel();
      subscription.remove();
    };
  }, [activeTabId]);

  const closeBrowser = useMemoizedFn(() => {
    // Same as pulling the sheet down: keep the tab so the user can come back.
    setPartialBrowserState({
      isShowBrowser: false,
      isShowSearch: false,
      searchText: '',
      searchTabId: '',
      trigger: '',
    });
  });

  const handlePress = useMemoizedFn(async () => {
    let navigation = PERPS_NAVIGATION;
    let request: ReturnType<typeof browserPerpsNavigation.begin>;
    if (IS_ANDROID) {
      if (
        !canBrowserTabOpenExternalUrl(activeTabId) ||
        !navigationRef.isReady()
      ) {
        return;
      }
      request = browserPerpsNavigation.begin(() => {
        requestRef.current = undefined;
        if (canBrowserTabOpenExternalUrl(activeTabId)) {
          closeBrowser();
        }
      });
      if (!request) {
        return;
      }
      requestRef.current = request;
      const currentRequest = request;
      navigation = {
        push: (...args) => {
          if (
            !currentRequest.isPending() ||
            !canBrowserTabOpenExternalUrl(activeTabId) ||
            !navigationRef.isReady()
          ) {
            currentRequest.cancel();
            return;
          }
          const [name, params] = args;
          if (
            name === RootNames.StackTransaction &&
            params?.screen === RootNames.Perps
          ) {
            naviPush(name, {
              ...params,
              browserPerpsNavigationId: currentRequest.id,
            });
          }
        },
      };
    }

    const account = resolveHyperliquidPerpsAccount({
      dapp: dapps[HYPERLIQUID_APP_ORIGIN],
      accounts: storeApiAccounts.getAccounts(),
      enablePerpsWatchAddress,
    });

    if (!IS_ANDROID) {
      closeBrowser();
    }
    try {
      const result = account
        ? await navigateToPreferredPerps({
            account,
            navigation,
            source: SOURCE,
          })
        : await navigateToPerpsHome({ navigation, source: SOURCE });
      if (result === false) {
        request?.cancel();
      }
    } catch (error) {
      request?.cancel();
      console.error('[browserPerpsNavigation] navigation failed', error);
    }
  });

  return (
    <TouchableOpacity
      onPress={handlePress}
      hitSlop={5}
      activeOpacity={1}
      containerStyle={styles.touchable}>
      <View style={[styles.container, isCompact && styles.containerCompact]}>
        {IS_IOS ? (
          <>
            <BlurView
              style={StyleSheet.absoluteFill}
              blurType={isLight ? 'light' : 'dark'}
              blurAmount={5}
              reducedTransparencyFallbackColor={
                isLight
                  ? colors2024['neutral-bg-1']
                  : colors2024['neutral-bg-2']
              }
            />
            <View style={styles.tint} />
          </>
        ) : null}
        <Text
          style={[styles.text, isCompact && styles.textCompact]}
          numberOfLines={1}
          adjustsFontSizeToFit={width >= SHRINK_LABEL_FROM_WIDTH}>
          {t('page.browser.openInRabbyPerps')}
        </Text>
        <RcIconJumpCC
          width={isCompact ? 12 : 14}
          height={isCompact ? 12 : 14}
          strokeWidth={7 / 6}
          color={colors2024['neutral-body']}
        />
      </View>
    </TouchableOpacity>
  );
};

// Figma: a translucent tint over a 4.5px backdrop blur. The tint alone is
// see-through (dark neutral-bg-5 is 50% alpha), so it is only used on top of
// the iOS BlurView; Android has no blur and uses opaque colors instead.
const getStyle = createGetStyles2024(({ colors2024, isLight }) => {
  const tint = isLight
    ? colord(colors2024['neutral-bg-1']).alpha(0.6).toRgbString()
    : colors2024['neutral-bg-5'];
  const androidBackground = isLight
    ? colors2024['neutral-bg-1']
    : colors2024['neutral-bg-2'];

  return {
    // Gives way to the actions capsule on narrow screens. It has to be on the
    // touchable's container: `style` only reaches the view inside the button.
    touchable: {
      flexShrink: 1,
    },
    container: {
      // Same height as the actions capsule (handle row 40 - bottom padding 7).
      height: 33,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingLeft: 13,
      paddingRight: 11,
      borderRadius: 19,
      borderCurve: 'continuous',
      overflow: 'hidden',
      backgroundColor: IS_IOS ? 'transparent' : androidBackground,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors2024['neutral-contrast'],
    },
    containerCompact: {
      gap: 3,
      paddingLeft: 10,
      paddingRight: 8,
    },
    tint: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: tint,
    },
    text: {
      flexShrink: 1,
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-body'],
    },
    textCompact: {
      fontSize: 12,
      lineHeight: 16,
    },
  };
});

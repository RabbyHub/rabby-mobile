import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import AppBottomSheetBackdrop from '@/components/patches/BottomSheetBackdrop';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { useBottomSheet } from '@gorhom/bottom-sheet';
import {
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated';

import AutoLockView from '@/components/AutoLockView';
import { BottomSheetHandlableView } from '@/components/customized/BottomSheetHandle';
import { BOTTOM_SHEET_EXTRA } from '@/constant/browser';
import { useBrowser } from '@/hooks/browser/useBrowser';
import { useBrowserHistoryCount } from '@/hooks/browser/useBrowserHistory';
import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import {
  EVENT_BROWSER_ACTION,
  EVENT_SHOW_BROWSER,
  EVENT_SHOW_BROWSER_MANAGE,
  eventBus,
} from '@/utils/events';
import { createGetStyles2024 } from '@/utils/styles';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BackHandler, Platform, useWindowDimensions, View } from 'react-native';
import { useShowAtOnceOnReturn } from '../BrowserHistoryLayer/useShowAtOnceOnReturn';
import { BrowserScreen } from '../BrowserScreen';
import { BrowserManage } from '../BrowserScreen/components/BrowserManage';
import { BrowserHandler } from './BrowserHandler';
import { BrowserFavoriteManage } from '../BrowserScreen/components/BrowserFavoriteManage';
import { withBrowserDappServices } from '@/hooks/browser/browserServiceDependencies';

export { BottomSheetDappInfoPopup } from './BottomSheetDappInfo';

const BrowserManageWithServices = withBrowserDappServices(BrowserManage);
const BrowserFavoriteManageWithServices = withBrowserDappServices(
  BrowserFavoriteManage,
);

/**
 * The sheet is retained while the browser is closed so its warm tabs survive,
 * but a rotation can leave a half-finished close animation behind: reanimated
 * keeps driving the position toward the open detent even though gorhom has
 * already marked the animation stopped, so the sheet peeks back in and covers
 * the Home page below. Clamp it shut whenever it drifts above the closed index.
 */
const ClosedBrowserSheetClamp = ({
  shouldBeClosed,
}: {
  shouldBeClosed: boolean;
}) => {
  const { animatedIndex, close } = useBottomSheet();
  const shouldBeClosedValue = useSharedValue(shouldBeClosed);
  const clampingValue = useSharedValue(false);

  React.useEffect(() => {
    shouldBeClosedValue.value = shouldBeClosed;
    if (!shouldBeClosed) {
      clampingValue.value = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldBeClosed]);

  useAnimatedReaction(
    () => animatedIndex.value,
    index => {
      'worklet';
      if (!shouldBeClosedValue.value) {
        return;
      }
      if (index <= -1) {
        clampingValue.value = false;
        return;
      }
      if (clampingValue.value) {
        return;
      }
      clampingValue.value = true;
      runOnJS(close)();
    },
    [animatedIndex, shouldBeClosedValue, clampingValue],
  );

  return null;
};

export const BottomSheetBrowser = () => {
  const { safeOffScreenTop } = useSafeSizes();
  const { browserState, setPartialBrowserState, onHideBrowser, terminateTabs } =
    useBrowser();
  const { styles } = useTheme2024({
    getStyle,
  });

  const [isLoad, setIsLoad] = useState(Platform.OS === 'ios');
  const isBrowserVisible =
    browserState.isShowBrowser || browserState.isShowSearch;

  const modalRef = useRef<AppBottomSheetModal>(null);
  const { animationConfigs, onSheetUp } = useShowAtOnceOnReturn();
  const { width } = useWindowDimensions();
  const browserHistoryCount = useBrowserHistoryCount();

  const snapPoints = useMemo(() => {
    return [safeOffScreenTop];
  }, [safeOffScreenTop]);

  const isTransparent = useMemo(() => {
    return (
      browserState.trigger === 'home' &&
      !browserHistoryCount &&
      !browserState.searchText.trim() &&
      browserState.isShowSearch
    );
  }, [
    browserHistoryCount,
    browserState.isShowSearch,
    browserState.searchText,
    browserState.trigger,
  ]);

  useEffect(() => {
    if (browserState.isShowBrowser && !isLoad) {
      setTimeout(() => {
        setIsLoad(true);
      }, 250);
    }
  }, [browserState.isShowBrowser, isLoad]);

  useEffect(() => {
    if (browserState.isShowBrowser) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [browserState.isShowBrowser]);

  // Tab cards show each tab's last capture. The one taken when a page loads
  // can come before a single-page app draws anything, so capture the page
  // again once the user has left it. The capture draws on the UI thread, so
  // it waits until the close animation has finished; the hidden page captures
  // as it was shown. A swipe-down close leaves the browser state shown until
  // then. The back button hides it first, so it marks its close here; other
  // closes that hide it first, like the footer's Home button, take their own
  // capture.
  const captureOnCloseRef = useRef(false);

  const handleBackPress = useCallback(() => {
    if (browserState.isShowBrowser) {
      captureOnCloseRef.current = !browserState.isShowSearch;
      setPartialBrowserState({
        isShowBrowser: false,
        isShowSearch: false,
        searchText: '',
      });
      return true;
    }
    return false;
  }, [
    browserState.isShowBrowser,
    browserState.isShowSearch,
    setPartialBrowserState,
  ]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBackPress,
    );
    return () => subscription.remove();
  }, [handleBackPress]);

  useEffect(() => {
    const handler = () => {
      modalRef?.current?.present();
    };
    eventBus.addListener(EVENT_SHOW_BROWSER, handler);

    return () => {
      eventBus.removeListener(EVENT_SHOW_BROWSER, handler);
    };
  }, []);

  // The retained sheet outlives the browser, so paint its backdrop only while
  // the browser is actually visible.
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) =>
      isBrowserVisible ? (
        <AppBottomSheetBackdrop
          {...props}
          pressBehavior="none"
          disappearsOnIndex={-1}
          appearsOnIndex={0}
        />
      ) : null,
    [isBrowserVisible],
  );

  return (
    <AppBottomSheetModal
      index={browserState.isShowBrowser ? 0 : -1}
      // enableContentPanningGesture={browserState.isShowSearch}
      enableContentPanningGesture={false}
      // No gesture surface while closed: a drifted sheet would swallow Home's
      // touches in the area it covers.
      enablePanDownToClose={isBrowserVisible}
      enableHandlePanningGesture={isBrowserVisible}
      name="urlWebviewContainerRef"
      ref={modalRef}
      snapPoints={snapPoints}
      enableDismissOnClose={false}
      animationConfigs={animationConfigs}
      keyboardBehavior="extend"
      // android_keyboardInputMode="adjustResize"
      backdropComponent={renderBackdrop}
      // enableBlurKeyboardOnGesture
      // handleStyle={styles.hidden}
      handleComponent={BrowserHandler}
      containerStyle={styles.customContentStyle}
      backgroundComponent={null}
      onChange={index => {
        if (index === -1) {
          const shouldCapture =
            captureOnCloseRef.current ||
            (browserState.isShowBrowser && !browserState.isShowSearch);
          captureOnCloseRef.current = false;
          if (shouldCapture) {
            eventBus.emit(EVENT_BROWSER_ACTION, { type: 'viewShot' });
          }
          // 手动下拉关闭？
          setPartialBrowserState({
            isShowBrowser: false,
            isShowSearch: false,
            searchText: '',
            searchTabId: '',
            trigger: '',
          });
          // onHideBrowser();
          terminateTabs();
        } else {
          onSheetUp();
        }
      }}>
      <AutoLockView
        as="View"
        // `pointerEvents` must be a prop (not style) to cover the webview subtree.
        pointerEvents={isBrowserVisible ? 'auto' : 'none'}
        style={[
          styles.customContentStyle,
          !isBrowserVisible && styles.offscreenContent,
        ]}>
        <ClosedBrowserSheetClamp shouldBeClosed={!isBrowserVisible} />
        {!isTransparent ? (
          <BottomSheetHandlableView
            style={[
              styles.customHandleContainer,
              {
                left: width / 2 - 25,
              },
            ]}>
            <View style={styles.customHandle} />
          </BottomSheetHandlableView>
        ) : null}
        {isLoad ? (
          <BrowserScreen style={isTransparent ? styles.transparent : null} />
        ) : (
          <View
            style={isTransparent ? styles.transparent : styles.placeholder}
          />
        )}
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

export const BrowserManagePopup = () => {
  const { safeOffScreenTop } = useSafeSizes();

  const { browserState, setPartialBrowserState } = useBrowser();
  const { colors2024, styles } = useTheme2024({ getStyle });

  const snapPoints = useMemo(() => {
    return [safeOffScreenTop - 40];
  }, [safeOffScreenTop]);

  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (browserState.isShowManage) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [browserState.isShowManage]);

  const handleBackPress = useCallback(() => {
    if (browserState.isShowManage) {
      setPartialBrowserState({
        isShowManage: false,
      });
      return true;
    }
    return false;
  }, [browserState.isShowManage, setPartialBrowserState]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBackPress,
    );
    return () => subscription.remove();
  }, [handleBackPress]);

  useEffect(() => {
    const handler = () => {
      modalRef?.current?.present();
    };
    eventBus.addListener(EVENT_SHOW_BROWSER_MANAGE, handler);

    return () => {
      eventBus.removeListener(EVENT_SHOW_BROWSER_MANAGE, handler);
    };
  }, []);

  return (
    <AppBottomSheetModal
      index={browserState.isShowManage ? 0 : -1}
      enableHandlePanningGesture
      enableContentPanningGesture={true}
      enablePanDownToClose
      // name="urlWebviewContainerRef"
      handleStyle={styles.handleStyle}
      handleIndicatorStyle={styles.handleIndicatorStyle}
      backgroundStyle={styles.sheetBackground}
      ref={modalRef}
      keyboardBehavior="extend"
      // android_keyboardInputMode="adjustResize"
      snapPoints={snapPoints}
      // enableDismissOnClose={false}
      onChange={index => {
        if (index === -1) {
          setPartialBrowserState({
            isShowManage: false,
          });
        }
      }}>
      <AutoLockView as="View">
        {browserState.isShowManage ? <BrowserManageWithServices /> : null}
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

export const BrowserFavoritePopup = () => {
  const { safeOffScreenTop } = useSafeSizes();

  const { browserState, setPartialBrowserState, openTab } = useBrowser();
  const { colors2024, styles } = useTheme2024({ getStyle });

  const snapPoints = useMemo(() => {
    return [safeOffScreenTop - 40];
  }, [safeOffScreenTop]);

  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (browserState.isShowFavorite) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [browserState.isShowFavorite]);

  const handleBackPress = useCallback(() => {
    if (browserState.isShowFavorite) {
      setPartialBrowserState({
        isShowFavorite: false,
      });
      return true;
    }
    return false;
  }, [browserState.isShowFavorite, setPartialBrowserState]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBackPress,
    );
    return () => subscription.remove();
  }, [handleBackPress]);

  useEffect(() => {
    const handler = () => {
      modalRef?.current?.present();
    };
    eventBus.addListener(EVENT_SHOW_BROWSER_MANAGE, handler);

    return () => {
      eventBus.removeListener(EVENT_SHOW_BROWSER_MANAGE, handler);
    };
  }, []);

  return (
    <AppBottomSheetModal
      index={browserState.isShowFavorite ? 0 : -1}
      enableHandlePanningGesture
      enableContentPanningGesture={true}
      enablePanDownToClose
      // name="urlWebviewContainerRef"
      handleStyle={styles.handleStyle}
      handleIndicatorStyle={styles.handleIndicatorStyle}
      backgroundStyle={styles.sheetBackground}
      ref={modalRef}
      keyboardBehavior="extend"
      // android_keyboardInputMode="adjustResize"
      snapPoints={snapPoints}
      // enableDismissOnClose={false}
      onChange={index => {
        if (index === -1) {
          setPartialBrowserState({
            isShowFavorite: false,
          });
        }
      }}>
      <AutoLockView as="View">
        {browserState.isShowFavorite ? (
          <BrowserFavoriteManageWithServices />
        ) : null}
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight }) => {
  // The surface of the manage and favorite pages. The handle and the sheet
  // background share it, so an opening sheet is solid before its page mounts.
  const manageSurface = {
    backgroundColor: isLight
      ? colors2024['neutral-bg-0']
      : colors2024['neutral-bg-1'],
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderCurve: 'continuous' as const,
  };

  return {
    hidden: {
      display: 'none',
    },
    offscreenContent: {
      opacity: 0,
    },
    customContentStyle: {
      position: 'relative',
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderCurve: 'continuous',
      overflow: 'hidden',
    },
    customHandleContainer: {
      position: 'absolute',
      top: 0,
      zIndex: 30,
      paddingTop: 10,
      paddingBottom: 4,
    },
    customHandle: {
      width: 50,
      height: 6,
      borderRadius: 105,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-bg-5'],
    },

    handleStyle: manageSurface,
    sheetBackground: manageSurface,
    handleIndicatorStyle: {
      backgroundColor: colors2024['neutral-bg-5'],
      height: 6,
      width: 50,
    },

    handleComponent: {
      position: 'absolute',
      top: -40,
      right: 10,
      zIndex: 100,
    },
    handleComponentContainer: {
      display: 'flex',
      backgroundColor: colors2024['neutral-bg-1'],
      alignItems: 'center',
      flexDirection: 'row',
      paddingVertical: 4,
      paddingHorizontal: 12,
      borderRadius: 19,
      borderCurve: 'continuous',
      gap: 8,
    },
    placeholder: {
      backgroundColor: colors2024['neutral-bg-1'],
      height: '100%',
    },

    transparent: { backgroundColor: 'transparent' },
  };
});

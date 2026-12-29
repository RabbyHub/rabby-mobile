import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BackHandler, View } from 'react-native';
import { useNavigationContainerRef } from '@react-navigation/native';
import { canoicalizeDappUrl } from '@rabby-wallet/base-utils/dist/isomorphic/url';

import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { SystemColumnInsetContext } from '@/components/SafeWindowFrame/backdrop';
import { RootNames, makeTxPageBackgroundColors } from '@/constant/layout';
import { IS_IOS } from '@/core/native/utils';
import { useAccounts } from '@/hooks/account';
import {
  browserApis,
  getBrowserStateSnapshot,
  useBrowserActiveTabState,
  useBrowserHistoryPages,
  useIsBrowserHistoryShown,
} from '@/hooks/browser/useBrowser';
import { useTheme2024 } from '@/hooks/theme';
import { useDapps } from '@/hooks/useDapps';
import { navigationRef as rootNavigationRef } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';
import type { HistoryLayerParamList } from '@/screens/Transaction/historyLayerNavigation';
import { resolveConnectedDappAccount } from './activeDappAccount';
import {
  BrowserHistoryNavigator,
  type BrowserHistoryNavigationRef,
} from './BrowserHistoryNavigator';
import {
  getCoveredRootPageKey,
  reopenHistoryLayerOnReturn,
} from './returnToHistoryLayer';
import { AT_ONCE, useShowAtOnceOnReturn } from './useShowAtOnceOnReturn';

const SNAP_POINTS = ['100%'];
// The sheet is already inset to the content column on the iPhone Duo outer
// screen, so the screens inside it must not inset themselves again.
const NO_COLUMN_INSET = { left: 0, right: 0 };
const CLEAR = { backgroundColor: 'transparent' };
// The back swipe uncovers the dapp page, which must not be dimmed until then.
const BACKDROP_PROPS = IS_IOS ? { style: CLEAR } : undefined;

function closeHistoryLayer() {
  browserApis.setPartialBrowserState({ isShowHistory: false });
}

function useActiveDappAccount() {
  const [{ url }] = useBrowserActiveTabState();
  const { dapps } = useDapps();
  const { accounts } = useAccounts({ disableAutoFetch: true });
  const dapp = dapps[canoicalizeDappUrl(url || '').origin];

  return useMemo(
    () => resolveConnectedDappAccount(dapp, accounts),
    [dapp, accounts],
  );
}

/**
 * Some actions in the layer start another flow (send, swap, bridge, receive).
 * They push on the root navigation, which the browser covers, so the browser
 * gives way, and comes back with the layer when the user goes back.
 */
function useYieldToRootNavigation(
  accountKey: string | undefined,
  navigationRef: BrowserHistoryNavigationRef,
) {
  const accountKeyRef = useRef(accountKey);
  accountKeyRef.current = accountKey;

  useEffect(() => {
    const openedOn = rootNavigationRef.getCurrentRoute()?.key;
    const coveredPageKey = getCoveredRootPageKey();

    return rootNavigationRef.addListener('state', () => {
      const current = rootNavigationRef.getCurrentRoute();
      if (
        !current ||
        current.key === openedOn ||
        current.name === RootNames.Unlock
      ) {
        return;
      }
      const layerState = navigationRef.isReady()
        ? navigationRef.getRootState()
        : undefined;
      // Still shown: nothing else, like a notification, has closed it already.
      if (
        getBrowserStateSnapshot().isShowHistory &&
        accountKeyRef.current &&
        layerState
      ) {
        reopenHistoryLayerOnReturn({
          coveredPageKey,
          pages: { accountKey: accountKeyRef.current, state: layerState },
        });
      }
      browserApis.setPartialBrowserState({
        isShowBrowser: false,
        isShowSearch: false,
        searchText: '',
        searchTabId: '',
        trigger: '',
      });
    });
  }, [navigationRef]);
}

function BrowserHistoryContent({
  navigationRef,
  onReady,
  onSwipedBack,
}: {
  navigationRef: BrowserHistoryNavigationRef;
  onReady: () => void;
  onSwipedBack: () => void;
}) {
  const account = useActiveDappAccount();
  const accountKey = account
    ? `${account.address.toLowerCase()}-${account.type}-${account.brandName}`
    : undefined;
  const leftPages = useBrowserHistoryPages();
  useYieldToRootNavigation(accountKey, navigationRef);

  return (
    <BrowserHistoryNavigator
      // Another wallet starts over: no rows, page cursor or late response of
      // the previous one can reach its list.
      key={accountKey}
      account={account}
      initialState={
        leftPages && leftPages.accountKey === accountKey
          ? leftPages.state
          : undefined
      }
      navigationRef={navigationRef}
      onReady={onReady}
      onClose={closeHistoryLayer}
      onSwipedBack={onSwipedBack}
    />
  );
}

/**
 * Keeps the sheet in step with `isShown` when the two change faster than the
 * sheet can move: gorhom drops a present() while the sheet is still closing,
 * and a close() before it has mounted.
 */
function useSheetInStep(isShown: boolean) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const isShownRef = useRef(isShown);
  const isPresentedRef = useRef(false);
  const closeConfigsRef = useRef<typeof AT_ONCE>(undefined);

  const present = useCallback(() => {
    isPresentedRef.current = true;
    modalRef.current?.present();
  }, []);

  useEffect(() => {
    isShownRef.current = isShown;
    if (!isShown) {
      modalRef.current?.close(closeConfigsRef.current);
    } else if (!isPresentedRef.current) {
      present();
    }
  }, [isShown, present]);

  const onChange = useCallback((index: number) => {
    if (index >= 0 && !isShownRef.current) {
      modalRef.current?.close();
    }
  }, []);

  /** For a sheet whose pages have already left the screen. */
  const skipCloseSlide = useCallback(() => {
    closeConfigsRef.current = AT_ONCE;
  }, []);

  const onDismiss = useCallback(() => {
    isPresentedRef.current = false;
    closeConfigsRef.current = undefined;
    if (isShownRef.current) {
      // Opened again before the sheet had finished closing.
      present();
    }
  }, [present]);

  return { modalRef, onChange, onDismiss, skipCloseSlide };
}

export function BrowserHistoryPopup() {
  const isShown = useIsBrowserHistoryShown();
  const { animationConfigs, onSheetUp } = useShowAtOnceOnReturn();
  const { styles } = useTheme2024({ getStyle });
  const { modalRef, onChange, onDismiss, skipCloseSlide } =
    useSheetInStep(isShown);
  const [hasPages, setHasPages] = useState(false);
  const handleChange = useCallback(
    (index: number) => {
      if (index >= 0) {
        onSheetUp();
      }
      onChange(index);
    },
    [onSheetUp, onChange],
  );
  const handleDismiss = useCallback(() => {
    setHasPages(false);
    onDismiss();
  }, [onDismiss]);
  const handleReady = useCallback(() => setHasPages(true), []);
  const handleSwipedBack = useCallback(() => {
    skipCloseSlide();
    closeHistoryLayer();
  }, [skipCloseSlide]);
  const navigationRef = useNavigationContainerRef<HistoryLayerParamList>();

  const handleBackPress = useCallback(() => {
    if (navigationRef.isReady() && navigationRef.canGoBack()) {
      navigationRef.goBack();
    } else {
      closeHistoryLayer();
    }
    return true;
  }, [navigationRef]);

  useEffect(() => {
    if (!isShown) {
      return;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBackPress,
    );
    return () => subscription.remove();
  }, [isShown, handleBackPress]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      name="browserHistoryLayer"
      index={0}
      snapPoints={SNAP_POINTS}
      handleComponent={null}
      animationConfigs={animationConfigs}
      // A sheet is one accessibility element by default, which would hide the
      // whole page from screen readers.
      accessible={false}
      enablePanDownToClose={false}
      enableHandlePanningGesture={false}
      enableContentPanningGesture={false}
      // Once the pages cover the sheet it is clear behind them, so that the
      // back swipe uncovers the dapp page.
      backgroundStyle={IS_IOS && hasPages ? CLEAR : styles.background}
      backdropProps={BACKDROP_PROPS}
      onChange={handleChange}
      onDismiss={handleDismiss}>
      <AutoLockView as="View" style={styles.container}>
        <SystemColumnInsetContext.Provider value={NO_COLUMN_INSET}>
          <View style={styles.container}>
            <BrowserHistoryContent
              navigationRef={navigationRef}
              onReady={handleReady}
              onSwipedBack={handleSwipedBack}
            />
          </View>
        </SystemColumnInsetContext.Provider>
      </AutoLockView>
    </AppBottomSheetModal>
  );
}

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  background: {
    borderRadius: 0,
    backgroundColor: makeTxPageBackgroundColors({ isLight, colors2024 }),
  },
  container: {
    flex: 1,
  },
}));

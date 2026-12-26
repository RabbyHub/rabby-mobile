import React, { memo, useCallback, useEffect, useState } from 'react';
import { InteractionManager, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  RootScenePager,
  type RootScenePagerGestureMode,
  type RootScenePagerProps,
} from '@rabby-wallet/rn-collapsible-scene-view';
import {
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AccountSwitcherModal } from '@/components/AccountSwitcher/Modal';
import { RootNames } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import {
  type GetNestedScreenRouteProp,
  type TransactionNavigatorParamList,
  type SwapBridgeTab,
} from '@/navigation-type';
import { createGetStyles2024 } from '@/utils/styles';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';

import { Bridge } from './Bridge';
import {
  SwapBridgeActivationProbe,
  useSwapBridgeContentRenderMark,
  useSwapBridgeRouteRenderMark,
} from './diagnostics/activation';
import { useSwapBridgeTabRegression } from './diagnostics/useTabRegression';
import Swap from './Swap';
import { TokenInfoPopup } from '../Swap/components/TokenInfoPopup';
import { withSwapService } from '../Swap/swapServiceDependencies';
import { RenderActivityAuditBoundary } from '@/hooks/storeActivity/RenderActivityAuditBoundary';
import { isSwapBridgeSceneActive } from './sceneActivation';
import { getSwapBridgeActiveTab } from './navigationParams';
import {
  createInitialMountedSwapBridgeScenes,
  mountSwapBridgeScene,
} from './sceneMounting';
import { useRootPagerEnabled } from '@/hooks/useRootPagerEnabled';
import { useRootScenePagerBackGesture } from '@/hooks/useRootScenePagerBackGesture';

const NEIGHBOR_SCENE_PREWARM_DELAY_MS = 800;
const ROOT_SCENES: readonly SwapBridgeTab[] = ['swap', 'bridge'];
// `edge-handoff` (A): every page hands a rightward drag that starts on the
// native back edge to the system. Flip to `boundary-handoff` (B) to give the
// system gesture only to the first sub-screen.
const ROOT_PAGER_GESTURE_MODE: RootScenePagerGestureMode = 'edge-handoff';

// Keyboard visibility and pager prewarm change independently of these hosts.
// The hosts still observe their own visibility and receive new titles on tab changes.
const AccountModal = memo(AccountSwitcherModal);
const TokenPopup = memo(TokenInfoPopup);

type SwapBridgeRoute = GetNestedScreenRouteProp<
  'TransactionNavigatorParamList',
  typeof RootNames.SwapBridge | typeof RootNames.MultiSwapBridge
>;

type SwapBridgeScreenProps = {
  isForMultipleAddress?: boolean;
};

// The business form and its subscriptions stay unchanged; only the scene
// activity reaches this boundary, so pager previews never activate quotes.
const SwapBridgeRootPage = memo(function SwapBridgeRootPage({
  tab,
  tabSelected,
  sceneActive,
  isForMultipleAddress,
}: {
  tab: SwapBridgeTab;
  tabSelected: boolean;
  sceneActive: boolean;
  isForMultipleAddress: boolean;
}) {
  const Component =
    tab === 'swap'
      ? isForMultipleAddress
        ? Swap.ForMultipleAddress
        : Swap
      : isForMultipleAddress
      ? Bridge.ForMultipleAddress
      : Bridge;
  return (
    <RenderActivityAuditBoundary
      active={sceneActive && tabSelected}
      label={`${tab}.page`}>
      <Component
        tabSelected={tabSelected}
        sceneActive={sceneActive}
        diagnosticActive={isNonProductionDiagnosticsEnabled && sceneActive}
      />
    </RenderActivityAuditBoundary>
  );
});

function SwapBridgeScreenContent({
  isForMultipleAddress = false,
}: SwapBridgeScreenProps) {
  const { t } = useTranslation();
  const route = useRoute<SwapBridgeRoute>();
  const navigation =
    useNavigation<
      NativeStackNavigationProp<
        TransactionNavigatorParamList,
        typeof RootNames.SwapBridge | typeof RootNames.MultiSwapBridge
      >
    >();
  const activeTab = getSwapBridgeActiveTab(route.params);
  useSwapBridgeContentRenderMark(activeTab);
  const [visitedScenes, setVisitedScenes] = useState(() =>
    createInitialMountedSwapBridgeScenes(activeTab),
  );
  // Render a newly selected scene immediately; the effect only remembers it
  // for later visits. No service-ready or route-param update needs a blank frame.
  const mountedScenes = mountSwapBridgeScene(visitedScenes, activeTab);
  useEffect(() => {
    setVisitedScenes(current => mountSwapBridgeScene(current, activeTab));
  }, [activeTab]);
  // Swap-again can leave an earlier SwapBridge route mounted. Shared scene
  // modals must have only one focused host.
  const isScreenFocused = useIsFocused();
  const pagerEnabled = useRootPagerEnabled(isScreenFocused);
  // Prepare the neighbouring form outside the initial render, without
  // activating it: the incoming page is already laid out when a drag starts.
  const [prewarm, setPrewarm] = useState(false);
  useEffect(() => {
    if (!pagerEnabled || prewarm) {
      return;
    }
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;
    let idleId: number | undefined;

    const schedulePrewarm = () => {
      if (cancelled) {
        return;
      }
      timerId = setTimeout(() => {
        if (cancelled) {
          return;
        }
        if (typeof requestIdleCallback === 'function') {
          idleId = requestIdleCallback(() => {
            if (!cancelled) {
              setPrewarm(true);
            }
          });
          return;
        }
        setPrewarm(true);
      }, NEIGHBOR_SCENE_PREWARM_DELAY_MS);
    };

    const interactionTask =
      InteractionManager.runAfterInteractions(schedulePrewarm);

    return () => {
      cancelled = true;
      interactionTask?.cancel?.();
      if (timerId !== undefined) {
        clearTimeout(timerId);
      }
      if (idleId !== undefined && typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(idleId);
      }
    };
  }, [pagerEnabled, prewarm]);
  const { styles } = useTheme2024({ getStyle });
  useSwapBridgeTabRegression(activeTab, navigation);

  // The route param is the settled tab; the pager only moves it on settle.
  useRootScenePagerBackGesture({
    atFirstPage: activeTab === 'swap',
    gestureMode: ROOT_PAGER_GESTURE_MODE,
  });

  const onSettled = useCallback(
    (key: string) => {
      const tab = key as SwapBridgeTab;
      if (tab !== activeTab) {
        navigation.setParams({ activeTab: tab });
      }
    },
    [activeTab, navigation],
  );

  const renderPage = useCallback<RootScenePagerProps['renderPage']>(
    (key, context) => {
      const tab = key as SwapBridgeTab;
      // Mount what the track is revealing or prewarming; retention after the
      // swipe comes from the visited-scene state.
      if (!mountedScenes[tab] && !context.visible && !prewarm) {
        return null;
      }
      return (
        <SwapBridgeRootPage
          tab={tab}
          tabSelected={activeTab === tab}
          sceneActive={isSwapBridgeSceneActive({
            activeTab,
            scene: tab,
            screenFocused: isScreenFocused,
          })}
          isForMultipleAddress={isForMultipleAddress}
        />
      );
    },
    [activeTab, isForMultipleAddress, isScreenFocused, mountedScenes, prewarm],
  );

  return (
    <View style={styles.container}>
      {isNonProductionDiagnosticsEnabled ? (
        <SwapBridgeActivationProbe activeTab={activeTab} />
      ) : null}
      {isScreenFocused && (
        <AccountModal
          forScene="MakeTransactionAbout"
          inScreen
          title={t(
            activeTab === 'bridge'
              ? 'component.AccountSelector.selectWalletToBridge'
              : 'component.AccountSelector.selectWalletToSwap',
          )}
        />
      )}
      <RootScenePager
        keys={ROOT_SCENES}
        requestedKey={activeTab}
        onSettled={onSettled}
        renderPage={renderPage}
        enabled={pagerEnabled}
        gestureMode={ROOT_PAGER_GESTURE_MODE}
        testID="swap-bridge-root"
      />
      <TokenPopup />
    </View>
  );
}

const SwapBridgeScreenBase = withSwapService(SwapBridgeScreenContent, {
  fallback: <View />,
});

function SwapBridgeScreenRouteEntry(props: SwapBridgeScreenProps) {
  const route = useRoute<SwapBridgeRoute>();
  const initialTab = getSwapBridgeActiveTab(route.params);
  useSwapBridgeRouteRenderMark(initialTab);

  return <SwapBridgeScreenBase {...props} />;
}

function ForMultipleAddress() {
  return <SwapBridgeScreenRouteEntry isForMultipleAddress />;
}

export const SwapBridgeScreenForMultipleAddress = ForMultipleAddress;

const SwapBridgeScreen = Object.assign(SwapBridgeScreenRouteEntry, {
  ForMultipleAddress,
});

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flex: 1,
    backgroundColor: colors2024['neutral-bg-1'],
  },
}));

export default SwapBridgeScreen;

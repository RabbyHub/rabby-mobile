import React, { useCallback } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { useNavigationState } from '@react-navigation/native';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';
import { HeaderAccountSwitcher } from '@/components/AccountSwitcher/HeaderAccountSwitcher';
import { Text } from '@/components/Typography';
import { RootNames, ScreenLayouts } from '@/constant/layout';
import { HeaderBackPressable } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import type { SwapBridgeTab } from '@/navigation-type';
import { createGetStyles2024 } from '@/utils/styles';
import { BridgeHeader } from '../Bridge/components/BridgeHeader';
import { SwapHeader } from '../Swap/components/Header';
import { getSwapBridgeActiveTab } from './navigationParams';

// The account is shared across tabs. Its own account and theme subscriptions
// keep the pill current without rebuilding it when only the history action changes.
const AccountPill = React.memo(HeaderAccountSwitcher);

const TABS: { key: SwapBridgeTab; title: string }[] = [
  { key: 'swap', title: 'Swap' },
  { key: 'bridge', title: 'Bridge' },
  // 这两个 tab 不需要翻译，确保长度固定
];

function SwapBridgeHeaderTitle({
  activeTab,
  onTabPress,
}: {
  activeTab: SwapBridgeTab;
  onTabPress: (tab: SwapBridgeTab) => void;
}) {
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={styles.headerTabs}>
      {TABS.map(tab => {
        const isActive = activeTab === tab.key;

        return (
          <Pressable
            key={tab.key}
            hitSlop={8}
            style={styles.headerTab}
            onPress={() => onTabPress(tab.key)}>
            {/* The active tab grows 17px/700 -> 20px/800. A label box sized by
                the visible text would resize the whole header row on every tab
                switch, so each label keeps its own container pinned to the
                active metrics (same approach as the Perps mode switch). */}
            <View style={styles.headerTabLabel}>
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                aria-hidden
                numberOfLines={1}
                pointerEvents="none"
                style={[
                  styles.headerTabText,
                  styles.headerTabTextActive,
                  styles.headerTabLabelGhost,
                ]}>
                {tab.title}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.headerTabText,
                  isActive && styles.headerTabTextActive,
                  styles.headerTabLabelOverlay,
                ]}>
                {tab.title}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function SwapBridgeHeaderRight({
  activeTab,
  isForMultipleAddress,
}: {
  activeTab: SwapBridgeTab;
  isForMultipleAddress: boolean;
}) {
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={styles.headerRight}>
      <AccountPill
        forScene="MakeTransactionAbout"
        formatDefaultAliasAsAddress
        maxWidth={170}
        style={styles.headerAccountSwitcher}
      />
      <View style={styles.headerAction}>
        {activeTab === 'swap' ? (
          <SwapHeader isForMultipleAddress={isForMultipleAddress} />
        ) : (
          <BridgeHeader isForMultipleAddress={isForMultipleAddress} />
        )}
      </View>
    </View>
  );
}

export function SwapBridgeHeader({
  route,
  navigation,
}: NativeStackHeaderProps) {
  const activeTab = getSwapBridgeActiveTab(route.params);
  // Native-stack renders the header inside this route's navigation context.
  // Swap-again may leave another route mounted, but only the top-most route
  // should host shared account/history actions.
  //
  // `useIsFocused()` only flips after the native transition finishes, so
  // returning to this screen used to paint the header without the account chip
  // and the history action for the whole pop animation - they showed up only
  // after it settled (QA 1483). The navigator state already points at this
  // route on the first frame of the pop, so read that instead.
  const routeKey = route.key;
  const isTopRoute = useNavigationState(state => {
    const routes = state.routes;
    return routes[routes.length - 1]?.key === routeKey;
  });
  const { styles } = useTheme2024({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();
  const onTabPress = useCallback(
    (tab: SwapBridgeTab) => {
      if (tab !== activeTab) {
        if (Platform.OS === 'android') {
          Keyboard.dismiss();
        }
        navigation.setParams({ activeTab: tab });
      }
    },
    [activeTab, navigation],
  );

  return (
    <View
      testID="swap-bridge-header"
      style={[styles.headerOuter, { paddingTop: headerTop }]}>
      <View
        testID="swap-bridge-header-row"
        style={[
          styles.headerInner,
          {
            paddingLeft: 12 + columnInset.left,
            paddingRight: 16 + columnInset.right,
          },
        ]}>
        <View style={styles.headerLeft}>
          <HeaderBackPressable style={styles.headerBackButton} />
          <SwapBridgeHeaderTitle
            activeTab={activeTab}
            onTabPress={onTabPress}
          />
        </View>
        {isTopRoute && (
          <SwapBridgeHeaderRight
            activeTab={activeTab}
            isForMultipleAddress={route.name === RootNames.MultiSwapBridge}
          />
        )}
      </View>
    </View>
  );
}

export function renderSwapBridgeHeader(props: NativeStackHeaderProps) {
  return <SwapBridgeHeader {...props} />;
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  headerOuter: {
    backgroundColor: colors2024['neutral-bg-1'],
  },
  headerInner: {
    // The transparent header overlays the page; screens pad by safeOffHeader
    // (`ScreenLayouts.headerAreaHeight + top`). Keep the bar height aligned so
    // the opaque header never covers the top of Swap/Bridge content.
    height: ScreenLayouts.headerAreaHeight,
    paddingLeft: 12,
    paddingRight: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  headerTabs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  headerBackButton: {
    marginLeft: 0,
    paddingLeft: 0,
  },
  headerTab: {
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTabText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colors2024['neutral-info'],
  },
  headerTabTextActive: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    fontSize: 20,
    lineHeight: 24,
  },
  headerTabLabel: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  // Invisible active-metric copy: it is the only child in flow, so the label
  // box always reserves the widest (active) text size.
  headerTabLabelGhost: {
    opacity: 0,
  },
  headerTabLabelOverlay: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    textAlign: 'center',
    textAlignVertical: 'center',
    top: 0,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'flex-end',
    gap: 8,
  },
  headerAccountSwitcher: {
    flexShrink: 1,
    minWidth: 0,
  },
  headerAction: {
    // SwapHeader renders a 30dp action and BridgeHeader a 32dp one. Without a
    // shared slot the account chip + history group would shift by the 2dp
    // difference every time the active page changes.
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
    width: 32,
  },
}));

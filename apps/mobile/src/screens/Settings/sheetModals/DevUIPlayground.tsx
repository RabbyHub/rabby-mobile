import React, { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { RcArrowRightCC } from '@/assets/icons/common';

import { AppBottomSheetModal } from '@/components';
import { useSheetModals } from '@/hooks/useSheetModal';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { atom, useAtom } from 'jotai';
import AutoLockView from '@/components/AutoLockView';
import { useSafeAndroidBottomSizes } from '@/hooks/useAppLayout';

import { RcCode } from '@/assets/icons/settings';
import { DevTestItem, GeneralTestItem } from './testDevUtils';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { StackActions } from '@react-navigation/native';
import { E2E_ID } from '@/constant/e2e';
import { RootNames } from '@/constant/layout';
import { useDevServerModalVisible } from '../Modals/DevModalDevServer';
import { toast } from '@/components2024/Toast';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Text } from '@/components/Typography';
import { useShowMarkdownInWebVIewTester } from './MarkdownInWebViewTester';

const devUIPlaygroundModalVisibleAtom = atom(false);
export function useDevUIPlaygroundModalVisible() {
  const [devUIPlaygroundModalVisible, setDevUIPlaygroundModalVisible] = useAtom(
    devUIPlaygroundModalVisibleAtom,
  );

  return {
    devUIPlaygroundModalVisible,
    setDevUIPlaygroundModalVisible,
  };
}

/**
 * Deliberately shares one Gesture object between two GestureDetectors to
 * exercise the RNGH defensive patch: DEBUG builds throw, regression builds
 * log a warning and show a toast.
 */
function SharedGestureGuardCase() {
  const sharedGesture = React.useMemo(() => Gesture.Pan(), []);
  return (
    <View
      style={{
        height: 80,
        marginTop: 12,
        flexDirection: 'row',
        gap: 8,
      }}>
      <GestureDetector gesture={sharedGesture}>
        <View
          style={{
            flex: 1,
            height: 80,
            borderRadius: 8,
            backgroundColor: '#334155',
          }}
        />
      </GestureDetector>
      <GestureDetector gesture={sharedGesture}>
        <View
          style={{
            flex: 1,
            height: 80,
            borderRadius: 8,
            backgroundColor: '#475569',
          }}
        />
      </GestureDetector>
    </View>
  );
}

export default function DevUIPlaygroundModal({
  onCancel,
}: RNViewProps & {
  onCancel?(): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { toggleShowSheetModal } = useSheetModals({
    devUIPlayground: modalRef,
  });

  const {
    devUIPlaygroundModalVisible: visible,
    setDevUIPlaygroundModalVisible,
  } = useDevUIPlaygroundModalVisible();

  useEffect(() => {
    toggleShowSheetModal('devUIPlayground', visible || 'destroy');
  }, [visible, toggleShowSheetModal]);

  const {
    styles,
    colors2024,
    classicalColors: colors,
  } = useTheme2024({ getStyle: getStyles });

  const handleCancel = useCallback(() => {
    setDevUIPlaygroundModalVisible(false);
    onCancel?.();
  }, [setDevUIPlaygroundModalVisible, onCancel]);

  const navigation = useRabbyAppNavigation();
  const { viewMarkdownInWebView } = useShowMarkdownInWebVIewTester();

  const { haventSetDevServer, setDevServerSettingsModalVisible } =
    useDevServerModalVisible();

  const [showSharedGestureCase, setShowSharedGestureCase] =
    React.useState(false);

  const Items = (() => {
    const list: DevTestItem[] = [
      {
        label: 'Shared Gesture Guard (defensive patch)',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          setShowSharedGestureCase(true);
        },
      },
      {
        label: 'Upgrade Prompt Preview',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: viewMarkdownInWebView,
      },
      {
        label: 'Animated View & Text',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIAnimatedTextAndView,
            }),
          );
        },
      },
      {
        label: 'Text & Colors',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIFontShowCase,
            }),
          );
        },
      },
      {
        label: 'Account, Brand & Address',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIAccountShowCase,
            }),
          );
        },
      },
      {
        label: 'Safe SVG Media',
        testID: E2E_ID.playground.safeSvgEntry,
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUISafeSvgMedia,
            }),
          );
        },
      },
      {
        label: '2024 Components',
        testID: E2E_ID.playground.components2024Entry,
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIComponents2024ShowCase,
            }),
          );
        },
      },
      {
        label: 'Form',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIFormShowCase,
            }),
          );
        },
      },
      {
        label: 'Toast',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIToast,
            }),
          );
        },
      },
      {
        label: 'Notifications',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUINotifications,
            }),
          );
        },
      },
      {
        label: 'Screen Container',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIScreenContainerShowCase,
            }),
          );
        },
      },
      {
        label: 'Dapps',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIDapps,
            }),
          );
        },
      },
      {
        label: 'Built-in WebView Pages',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          if (__DEV__ && haventSetDevServer) {
            toast.show('Please set up the dev server first.');
            setDevServerSettingsModalVisible(true);
            return;
          }
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIBuiltInPages,
            }),
          );
        },
      },
      {
        label: 'Permissions',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevUIPermissions,
            }),
          );
        },
      },
    ];

    return list.filter(item => item.visible !== false);
  })();

  const { safeSizes } = useSafeAndroidBottomSizes({
    // sheetHeight: getFullHeight(Items.length),
    sheetHeight: getFullHeight(5),
    containerPaddingBottom: SIZES.containerPb,
  });

  return (
    <AppBottomSheetModal
      backgroundStyle={styles.sheet}
      ref={modalRef}
      index={0}
      snapPoints={[safeSizes.sheetHeight]}
      handleStyle={styles.handleStyle}
      onDismiss={handleCancel}
      enableContentPanningGesture>
      <AutoLockView
        as="View"
        style={[
          styles.container,
          {
            paddingBottom: safeSizes.containerPaddingBottom,
          },
        ]}>
        <Text style={styles.title}>Component Playground</Text>
        <BottomSheetScrollView contentContainerStyle={styles.mainContainer}>
          {Items.map((item, idx) => {
            const itemKey = `testitem-${item.label}`;

            return (
              <GeneralTestItem
                {...item}
                key={itemKey}
                itemIndex={idx}
                afterPress={async result => {
                  if (!result?.keepModalVisible) {
                    setDevUIPlaygroundModalVisible(false);
                  }
                }}>
                <View style={styles.leftCol}>
                  <View style={styles.iconWrapper}>{item.icon}</View>
                  <Text style={styles.settingItemLabel}>{item.label}</Text>
                </View>
                <RcArrowRightCC color={colors2024['neutral-foot']} />
              </GeneralTestItem>
            );
          })}
          {showSharedGestureCase ? <SharedGestureGuardCase /> : null}
        </BottomSheetScrollView>
      </AutoLockView>
    </AppBottomSheetModal>
  );
}

const SIZES = {
  ITEM_HEIGHT: 60,
  ITEM_GAP: 12,
  titleMt: 6,
  titleHeight: 24,
  titleMb: 16,
  HANDLE_HEIGHT: 8,
  containerPb: 42,
};

function getFullHeight(itemsLen: number) {
  return (
    SIZES.HANDLE_HEIGHT +
    (SIZES.titleMt + SIZES.titleHeight + SIZES.titleMb) +
    (SIZES.ITEM_HEIGHT + SIZES.ITEM_GAP) * (itemsLen - 1) +
    SIZES.ITEM_HEIGHT +
    SIZES.containerPb
  );
}
const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors, isLight }) => {
    return {
      sheet: {
        backgroundColor: colors['neutral-bg-2'],
      },
      handleStyle: {
        height: 8,
        backgroundColor: colors['neutral-bg-2'],
      },
      container: {
        flex: 1,
        paddingVertical: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        height: '100%',
        paddingBottom: SIZES.containerPb,
        // ...makeDebugBorder('blue')
      },
      title: {
        fontSize: 20,
        fontWeight: '500',
        color: colors2024['neutral-title-1'],
        textAlign: 'center',

        marginTop: SIZES.titleMt,
        minHeight: SIZES.titleHeight,
        marginBottom: SIZES.titleMb,
        // ...makeDebugBorder('red'),
      },
      mainContainer: {
        width: '100%',
        paddingHorizontal: 20,
      },

      settingItem: {
        width: '100%',
        height: SIZES.ITEM_HEIGHT,
        paddingTop: 18,
        paddingBottom: 18,
        paddingHorizontal: 12,
        backgroundColor: !isLight
          ? colors2024['neutral-card-1']
          : colors['neutral-bg1'],
        borderRadius: 8,
        borderCurve: 'continuous',

        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      },
      notFirstOne: {
        marginTop: SIZES.ITEM_GAP,
      },
      leftCol: {
        flexDirection: 'row',
        alignItems: 'center',
      },
      labelIcon: { width: 18, height: 18 },
      iconWrapper: {
        width: 18,
        height: 18,
        marginRight: 8,
      },
      settingItemLabel: {
        color: colors2024['neutral-title-1'],
        fontSize: 16,
        fontStyle: 'normal',
        fontWeight: '500',
      },
    };
  },
);

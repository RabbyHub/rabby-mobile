import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { StackActions } from '@react-navigation/native';
import { atom, useAtom } from 'jotai';
import { AppBottomSheetModal } from '@/components';
import { useSheetModals } from '@/hooks/useSheetModal';
import { useTheme2024 } from '@/hooks/theme';
import { RcCode } from '@/assets/icons/settings';
import { E2E_ID } from '@/constant/e2e';
import { RootNames } from '@/constant/layout';
import { toast } from '@/components2024/Toast';
import { createGetStyles2024 } from '@/utils/styles';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useDevServerModalVisible } from '../Modals/DevModalDevServer';
import { useShowMarkdownInWebVIewTester } from './MarkdownInWebViewTester';
import { useDevEnvironmentNetworkModalVisible } from './devkits/EnvironmentNetworkModal';
import {
  DevKitsItem,
  type DevKitsItemProps,
  DevKitsListScroll,
  DevKitsSheet,
} from './devkits/shared';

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
    setDevUIPlaygroundModalVisible: setVisible,
  } = useDevUIPlaygroundModalVisible();

  useEffect(() => {
    toggleShowSheetModal('devUIPlayground', visible || 'destroy');
  }, [visible, toggleShowSheetModal]);

  const { styles } = useTheme2024({ getStyle });

  const handleDismiss = useCallback(() => {
    setVisible(false);
    onCancel?.();
  }, [onCancel, setVisible]);

  const navigation = useRabbyAppNavigation();
  const { viewMarkdownInWebView } = useShowMarkdownInWebVIewTester();
  const { haventSetDevServer } = useDevServerModalVisible();
  const { setDevEnvironmentNetworkModalVisible } =
    useDevEnvironmentNetworkModalVisible();

  const [showSharedGestureCase, setShowSharedGestureCase] =
    React.useState(false);

  const openScreen = useCallback(
    (screen: (typeof RootNames)[keyof typeof RootNames]) => {
      setVisible(false);
      navigation.dispatch(
        StackActions.push(RootNames.StackTestkits, {
          screen,
        }),
      );
    },
    [navigation, setVisible],
  );

  const items: DevKitsItemProps[] = useMemo(
    () => [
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
        onPress: () => {
          setVisible(false);
          viewMarkdownInWebView();
        },
      },
      {
        label: 'Animated View & Text',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIAnimatedTextAndView),
      },
      {
        label: 'Text & Colors',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIFontShowCase),
      },
      {
        label: 'Account, Brand & Address',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIAccountShowCase),
      },
      {
        label: 'Safe SVG Media',
        testID: E2E_ID.playground.safeSvgEntry,
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUISafeSvgMedia),
      },
      {
        label: '2024 Components',
        testID: E2E_ID.playground.components2024Entry,
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIComponents2024ShowCase),
      },
      {
        label: 'Form',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIFormShowCase),
      },
      {
        label: 'Toast',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIToast),
      },
      {
        label: 'Notifications',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUINotifications),
      },
      {
        label: 'Screen Container',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIScreenContainerShowCase),
      },
      {
        label: 'Dapps',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIDapps),
      },
      {
        label: 'Built-in WebView Pages',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          if (__DEV__ && haventSetDevServer) {
            toast.show('Please set up the dev server first.');
            setVisible(false);
            setDevEnvironmentNetworkModalVisible(true, 'lan-dev-server');
            return;
          }
          openScreen(RootNames.DevUIBuiltInPages);
        },
      },
      {
        label: 'Permissions',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIPermissions),
      },
    ],
    [
      haventSetDevServer,
      openScreen,
      setDevEnvironmentNetworkModalVisible,
      setVisible,
      styles.labelIcon,
      viewMarkdownInWebView,
    ],
  );

  return (
    <DevKitsSheet
      modalRef={modalRef}
      visible={visible}
      onDismiss={handleDismiss}
      title="UI Playground"
      canGoBack={false}
      onBack={() => undefined}>
      <DevKitsListScroll>
        {items.map((item, idx) => (
          <DevKitsItem
            {...item}
            key={`ui-playground-${item.label}`}
            itemIndex={idx}
          />
        ))}
        {showSharedGestureCase ? <SharedGestureGuardCase /> : null}
      </DevKitsListScroll>
    </DevKitsSheet>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  labelIcon: {
    width: 18,
    height: 18,
    color: colors2024['neutral-body'],
  },
}));

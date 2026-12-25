import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, View } from 'react-native';
import { atom, useAtom } from 'jotai';
import { AppBottomSheetModal } from '@/components';
import { RcArrowRightCC } from '@/assets/icons/common';
import { RcClearPending, RcCode, RcInfo } from '@/assets/icons/settings';
import { Text } from '@/components/Typography';
import { toast } from '@/components2024/Toast';
import { BUILD_CHANNEL, BUILD_GIT_INFO } from '@/constant/env';
import { useTheme2024 } from '@/hooks/theme';
import { useClearBrowserData } from '@/hooks/browser/useClearBrowserData';
import { useForceLocalVersionForNonProduction } from '@/hooks/version';
import { useSheetModals } from '@/hooks/useSheetModal';
import { promptLocalStorageArchiveShare } from '@/utils/promptLocalStorageArchive';
import { createGetStyles2024 } from '@/utils/styles';
import { useBottomSheetSubscreen } from '@/components2024/BottomSheetSubscreen';
import {
  DevKitsItem,
  DevKitsListScroll,
  DevKitsSheet,
  DevKitsSubscreenView,
} from './shared';
import { ForceLocalVersionContent } from '../DevForceLocalVersionSelector';
import { OpenApiContent } from '../../components/OpenApiPopup';
import { DevServerSettingsContent } from '../../Modals/DevModalDevServer';
import { NetworkProxyRulesContent } from '../../components/NetworkProxyRulesPopup';
import { BuildInfoContent } from './BuildInfoContent';

type EnvScreen =
  | 'default'
  | 'build-info'
  | 'force-local-version'
  | 'backend-url'
  | 'lan-dev-server'
  | 'network-proxy-rules';

type EnvNetworkModalState = {
  visible: boolean;
  initialScreen?: EnvScreen;
};

const envNetworkModalStateAtom = atom<EnvNetworkModalState>({ visible: false });

export function useDevEnvironmentNetworkModalVisible() {
  const [state, setState] = useAtom(envNetworkModalStateAtom);
  const setDevEnvironmentNetworkModalVisible = useCallback(
    (visible: boolean, initialScreen?: EnvScreen) => {
      setState({
        visible,
        initialScreen: visible ? initialScreen : undefined,
      });
    },
    [setState],
  );
  return {
    devEnvironmentNetworkModalVisible: state.visible,
    devEnvironmentNetworkInitialScreen: state.initialScreen,
    setDevEnvironmentNetworkModalVisible,
  };
}

export default function DevEnvironmentNetworkModal({
  onCancel,
}: RNViewProps & {
  onCancel?(): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { toggleShowSheetModal } = useSheetModals({
    envNetwork: modalRef,
  });
  const {
    devEnvironmentNetworkModalVisible: visible,
    devEnvironmentNetworkInitialScreen: initialScreen,
    setDevEnvironmentNetworkModalVisible: setVisible,
  } = useDevEnvironmentNetworkModalVisible();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { currentLocalVersion } = useForceLocalVersionForNonProduction();
  const { clearBrowserData } = useClearBrowserData();

  const { currentScreen, canGoBack, push, pop, reset } =
    useBottomSheetSubscreen<EnvScreen>('default');

  useEffect(() => {
    toggleShowSheetModal('envNetwork', visible || 'destroy');
  }, [toggleShowSheetModal, visible]);

  useEffect(() => {
    if (visible) {
      reset(initialScreen ?? 'default');
    }
  }, [initialScreen, reset, visible]);

  const handleDismiss = useCallback(() => {
    reset();
    setVisible(false);
    onCancel?.();
  }, [onCancel, reset, setVisible]);

  const headerTitle = useMemo(() => {
    switch (currentScreen) {
      case 'build-info':
        return 'Build Info';
      case 'force-local-version':
        return 'Force local version';
      case 'backend-url':
        return 'Backend Service URL';
      case 'lan-dev-server':
        return 'Dev Server Settings';
      case 'network-proxy-rules':
        return 'Network Proxy Rules';
      default:
        return 'Environment & Network';
    }
  }, [currentScreen]);

  const items = useMemo(
    () => [
      {
        label: 'Build Info',
        icon: <RcInfo style={styles.labelIcon} />,
        onPress: () => push('build-info'),
        rightNode: (
          <View style={styles.rightRow}>
            <Text style={styles.rightText}>
              {BUILD_CHANNEL} - {BUILD_GIT_INFO.BUILD_GIT_HASH}
            </Text>
            <RcArrowRightCC color={colors2024['neutral-foot']} />
          </View>
        ),
      },
      {
        label: 'Force local version',
        icon: <RcInfo style={styles.labelIcon} />,
        onPress: () => push('force-local-version'),
        rightNode: (
          <View style={styles.rightRow}>
            <Text style={styles.rightText}>Runtime: {currentLocalVersion}</Text>
            <RcArrowRightCC color={colors2024['neutral-foot']} />
          </View>
        ),
      },
      {
        label: 'Backend Service URL',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => push('backend-url'),
      },
      {
        label: 'Network Proxy Rules',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => push('network-proxy-rules'),
      },
      {
        label: 'LAN Dev Server Settings',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => push('lan-dev-server'),
      },
      {
        label: 'Export Local Storage Archive',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          promptLocalStorageArchiveShare();
        },
      },
      {
        label: 'Clear Browser Data',
        icon: <RcClearPending style={styles.labelIcon} />,
        onPress: () => {
          Alert.alert(
            'Clear browser data',
            'Clears dapp history, bookmarks caches and every open tab.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Clear',
                style: 'destructive',
                onPress: () => {
                  clearBrowserData();
                  toast.success('Cleared');
                },
              },
            ],
          );
        },
      },
    ],
    [clearBrowserData, colors2024, currentLocalVersion, push, styles],
  );

  const renderContent = () => {
    switch (currentScreen) {
      case 'build-info':
        return (
          <DevKitsSubscreenView>
            <BuildInfoContent />
          </DevKitsSubscreenView>
        );
      case 'force-local-version':
        return (
          <DevKitsSubscreenView>
            <ForceLocalVersionContent
              onSelected={() => {
                pop();
              }}
            />
          </DevKitsSubscreenView>
        );
      case 'backend-url':
        return (
          <DevKitsSubscreenView>
            <OpenApiContent onDone={() => pop()} onCancel={() => pop()} />
          </DevKitsSubscreenView>
        );
      case 'lan-dev-server':
        return (
          <DevKitsSubscreenView>
            <DevServerSettingsContent
              onDone={() => pop()}
              onCancel={() => pop()}
            />
          </DevKitsSubscreenView>
        );
      case 'network-proxy-rules':
        return (
          <DevKitsSubscreenView>
            <NetworkProxyRulesContent
              onDone={() => pop()}
              onCancel={() => pop()}
            />
          </DevKitsSubscreenView>
        );
      default:
        return (
          <DevKitsListScroll>
            {items.map((item, idx) => (
              <DevKitsItem
                {...item}
                key={`env-network-${item.label}`}
                itemIndex={idx}
              />
            ))}
          </DevKitsListScroll>
        );
    }
  };

  return (
    <DevKitsSheet
      modalRef={modalRef}
      visible={visible}
      onDismiss={handleDismiss}
      title={headerTitle}
      canGoBack={canGoBack}
      onBack={pop}>
      {renderContent()}
    </DevKitsSheet>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  labelIcon: {
    width: 18,
    height: 18,
    color: colors2024['neutral-body'],
  },
  rightText: {
    color: colors2024['neutral-body'],
    fontSize: 13,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
}));

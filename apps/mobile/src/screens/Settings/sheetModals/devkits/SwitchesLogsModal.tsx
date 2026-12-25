import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { atom, useAtom } from 'jotai';
import { StackActions } from '@react-navigation/native';
import { AppBottomSheetModal } from '@/components';
import { RcCode, RcLockWallet, RcPrivacyPolicy } from '@/assets/icons/settings';
import type { SwitchToggleType } from '@/components/customized/Switch2024';
import { APP_VERSIONS } from '@/constant';
import { RootNames } from '@/constant/layout';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useSheetModals } from '@/hooks/useSheetModal';
import { useTheme2024 } from '@/hooks/theme';
import {
  getEntryFreezeEnabled,
  setEntryFreezeEnabled,
} from '@/store/entryFreeze';
import { createGetStyles2024 } from '@/utils/styles';
import { DevKitsItem, DevKitsListScroll, DevKitsSheet } from './shared';
import { SwitchUserBehaviorTrackingOptOut } from '../../components/SwitchUserBehaviorTrackingOptOut';
import { SwitchShowFloatingUnlockStatusBar } from '../../components/SwitchFloatingView';
import { SwitchEntryFreeze } from '../../components/SwitchEntryFreeze';

const switchesLogsModalVisibleAtom = atom(false);

export function useDevSwitchesLogsModalVisible() {
  const [devSwitchesLogsModalVisible, setDevSwitchesLogsModalVisible] = useAtom(
    switchesLogsModalVisibleAtom,
  );
  return {
    devSwitchesLogsModalVisible,
    setDevSwitchesLogsModalVisible,
  };
}

export default function DevSwitchesLogsModal({
  onCancel,
}: RNViewProps & {
  onCancel?(): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { toggleShowSheetModal } = useSheetModals({
    switchesLogs: modalRef,
  });
  const {
    devSwitchesLogsModalVisible: visible,
    setDevSwitchesLogsModalVisible: setVisible,
  } = useDevSwitchesLogsModalVisible();
  const { styles } = useTheme2024({ getStyle });
  const navigation = useRabbyAppNavigation();

  const behaviorRef = useRef<SwitchToggleType>(null);
  const unlockBarRef = useRef<SwitchToggleType>(null);
  const entryFreezeRef = useRef<SwitchToggleType>(null);

  useEffect(() => {
    toggleShowSheetModal('switchesLogs', visible || 'destroy');
  }, [toggleShowSheetModal, visible]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    onCancel?.();
  }, [onCancel, setVisible]);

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

  const items = useMemo(
    () => [
      {
        label: 'User Behavior Tracking Opt-out',
        icon: <RcPrivacyPolicy style={styles.labelIcon} />,
        onPress: () => {
          behaviorRef.current?.toggle();
        },
        rightNode: (
          <SwitchUserBehaviorTrackingOptOut
            ref={behaviorRef}
            onPress={evt => evt.stopPropagation()}
          />
        ),
      },
      {
        label: 'Show Unlock Status Bar',
        icon: <RcLockWallet style={styles.labelIcon} />,
        onPress: () => {
          unlockBarRef.current?.toggle();
        },
        rightNode: (
          <SwitchShowFloatingUnlockStatusBar
            ref={unlockBarRef}
            onPress={evt => evt.stopPropagation()}
          />
        ),
      },
      {
        label: `Entry Freeze (app ${APP_VERSIONS.fromJs})`,
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          setEntryFreezeEnabled(!getEntryFreezeEnabled());
        },
        rightNode: <SwitchEntryFreeze onPress={evt => evt.stopPropagation()} />,
      },
      {
        label: 'Regression Switches',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevSwitches),
      },
      {
        label: 'High Performance',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevPerf),
      },
      {
        label: 'App File Logs',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DebugLogViewer),
      },
      {
        label: 'Startup Performance Logs',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.StartupPerformanceLogViewer),
      },
      {
        label: 'In-Memory Logs',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.InMemoryLogViewer),
      },
      {
        label: 'WalletConnect Log',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => openScreen(RootNames.DevUIWalletConnect),
      },
    ],
    [openScreen, styles.labelIcon],
  );

  return (
    <DevKitsSheet
      modalRef={modalRef}
      visible={visible}
      onDismiss={handleDismiss}
      title="Switches & Logs"
      canGoBack={false}
      onBack={() => undefined}>
      <DevKitsListScroll>
        {items.map((item, idx) => (
          <DevKitsItem
            {...item}
            key={`switches-logs-${item.label}`}
            itemIndex={idx}
          />
        ))}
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

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { atom, useAtom } from 'jotai';
import { StackActions } from '@react-navigation/native';
import { AppBottomSheetModal } from '@/components';
import { RcCode } from '@/assets/icons/settings';
import { toast } from '@/components2024/Toast';
import { RootNames } from '@/constant/layout';
import { useSheetModals } from '@/hooks/useSheetModal';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { downloadDbFile } from '@/databases/dbfs';
import { IS_IOS } from '@/core/native/utils';
import { perpsServiceApi } from '@/core/serviceApi/perps';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import {
  DevKitsItem,
  type DevKitsItemProps,
  DevKitsListScroll,
  DevKitsSheet,
} from './devkits/shared';

const devDataPlaygroundModalVisibleAtom = atom(false);
export function useDevDataPlaygroundModalVisible() {
  const [devDataPlaygroundModalVisible, setDataPlaygroundModalVisible] =
    useAtom(devDataPlaygroundModalVisibleAtom);

  return {
    devDataPlaygroundModalVisible,
    setDataPlaygroundModalVisible,
  };
}

export default function DevDataPlaygroundModal({
  onCancel,
}: RNViewProps & {
  onCancel?(): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { toggleShowSheetModal } = useSheetModals({
    devDataPlayground: modalRef,
  });

  const {
    devDataPlaygroundModalVisible: visible,
    setDataPlaygroundModalVisible: setVisible,
  } = useDevDataPlaygroundModalVisible();

  useEffect(() => {
    toggleShowSheetModal('devDataPlayground', visible || 'destroy');
  }, [visible, toggleShowSheetModal]);

  const { styles } = useTheme2024({ getStyle });

  const navigation = useRabbyAppNavigation();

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

  const items: DevKitsItemProps[] = useMemo(
    () =>
      [
        {
          label: 'SQLite',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: () => openScreen(RootNames.DevDataSQLite),
        },
        {
          label: 'Whitelist Data',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: () => openScreen(RootNames.DevDataWhitelist),
        },
        {
          label: 'Keyring Vault',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: () => openScreen(RootNames.DevDataKeyringVault),
        },
        {
          label: 'Contact Service',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: () => openScreen(RootNames.DevDataContactService),
        },
        {
          label: 'Keychain Data',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: () => openScreen(RootNames.DevDataKeychain),
        },
        {
          label: 'Benchmark Watch addresses',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: () => openScreen(RootNames.DevWatchAddressFixtureImport),
        },
        {
          label: 'File Capability',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: () => openScreen(RootNames.DevCapabilityFile),
        },
        {
          label: 'Reset Perps Store',
          icon: <RcCode style={styles.labelIcon} />,
          onPress: async () => {
            try {
              await perpsServiceApi.resetStore();
              toast.success('PERPS STORE RESET SUCCESS');
            } catch (error) {
              console.error(
                '[DevDataPlayground] reset perps store failed',
                error,
              );
              toast.error('PERPS STORE RESET FAILED');
            }
          },
        },
        {
          label: 'Download DB file',
          icon: <RcCode style={styles.labelIcon} />,
          visible: IS_IOS,
          onPress: async () => {
            downloadDbFile();
          },
        },
      ].filter(item => item.visible !== false),
    [openScreen, styles.labelIcon],
  );

  return (
    <DevKitsSheet
      modalRef={modalRef}
      visible={visible}
      onDismiss={handleDismiss}
      title="Data & Storage"
      canGoBack={false}
      onBack={() => undefined}>
      <DevKitsListScroll>
        {items.map((item, idx) => (
          <DevKitsItem
            {...item}
            key={`data-storage-${item.label}`}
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

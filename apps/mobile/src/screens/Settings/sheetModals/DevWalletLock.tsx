import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { atom, useAtom } from 'jotai';
import { AppBottomSheetModal } from '@/components';
import { RcArrowRightCC } from '@/assets/icons/common';
import {
  RcCode,
  RcCountdown,
  RcLockWallet,
  RcManagePassword,
} from '@/assets/icons/settings';
import { APP_FEATURE_SWITCH } from '@/constant';
import { useManagePasswordOnSettings } from '@/screens/ManagePassword/hooks';
import { requestLockWalletAndBackToUnlockScreen } from '@/hooks/navigation';
import { useSheetModals } from '@/hooks/useSheetModal';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { useBottomSheetSubscreen } from '@/components2024/BottomSheetSubscreen';
import { LastUnlockTimeLabel } from '../components/LockAbout';
import {
  DevKitsItem,
  type DevKitsItemProps,
  DevKitsListScroll,
  DevKitsSheet,
  DevKitsSubscreenView,
} from './devkits/shared';
import {
  KeychainAuthPlaygroundContent,
  KeychainStatusContent,
  StoredPasswordContent,
} from './devkits/WalletSecurityContent';

const walletLockTestItemModalVisibleAtom = atom(false);
export function useWalletLockTestItemModalVisible() {
  const [walletLockTestItemModalVisible, setWalletTestItemModalVisible] =
    useAtom(walletLockTestItemModalVisibleAtom);

  return {
    walletLockTestItemModalVisible,
    setWalletTestItemModalVisible,
  };
}

type WalletSecurityScreen =
  | 'default'
  | 'keychain-status'
  | 'stored-password'
  | 'keychain-auth';

const WALLET_SECURITY_TITLES: Record<
  Exclude<WalletSecurityScreen, 'default'>,
  string
> = {
  'keychain-status': 'Keychain Info',
  'stored-password': 'Stored Password',
  'keychain-auth': 'Keychain Auth Playground',
};

export default function WalletLockTestItemModal({
  onCancel,
}: RNViewProps & {
  onCancel?(): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { toggleShowSheetModal } = useSheetModals({
    walletLock: modalRef,
  });

  const {
    walletLockTestItemModalVisible: visible,
    setWalletTestItemModalVisible: setVisible,
  } = useWalletLockTestItemModalVisible();

  useEffect(() => {
    toggleShowSheetModal('walletLock', visible || 'destroy');
  }, [visible, toggleShowSheetModal]);

  const { styles, colors2024 } = useTheme2024({ getStyle });

  const { currentScreen, canGoBack, push, pop, reset } =
    useBottomSheetSubscreen<WalletSecurityScreen>('default');

  const handleDismiss = useCallback(() => {
    reset();
    setVisible(false);
    onCancel?.();
  }, [onCancel, reset, setVisible]);

  const {
    hasSetupCustomPassword,
    openManagePasswordSheetModal,
    openResetPasswordAndKeyringSheetModal,
  } = useManagePasswordOnSettings();

  const items: DevKitsItemProps[] = useMemo(() => {
    const list: DevKitsItemProps[] = [
      {
        label: 'Lock Wallet',
        icon: <RcLockWallet style={styles.labelIcon} />,
        disabled: !hasSetupCustomPassword,
        onPress: () => {
          requestLockWalletAndBackToUnlockScreen();
          setVisible(false);
        },
      },
      {
        label: hasSetupCustomPassword ? 'Clear Password' : 'Set Up Password',
        icon: <RcManagePassword style={styles.labelIcon} />,
        onPress: () => {
          setVisible(false);
          openManagePasswordSheetModal();
        },
        visible: APP_FEATURE_SWITCH.customizePassword || hasSetupCustomPassword,
      },
      {
        label: 'Clear Password and Keyrings',
        icon: <RcManagePassword style={styles.labelIcon} />,
        disabled: !hasSetupCustomPassword,
        onPress: () => {
          setVisible(false);
          openResetPasswordAndKeyringSheetModal();
        },
      },
      {
        label: 'Keychain Info',
        icon: <RcCountdown style={styles.labelIcon} />,
        onPress: () => push('keychain-status'),
        rightNode: (
          <View style={styles.rightRow}>
            <LastUnlockTimeLabel />
            <RcArrowRightCC
              color={colors2024['neutral-foot']}
              width={16}
              height={16}
            />
          </View>
        ),
      },
      {
        label: 'Stored Password',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => push('stored-password'),
      },
      {
        label: 'Keychain Auth Playground',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => push('keychain-auth'),
      },
    ];

    return list.filter(item => item.visible !== false);
  }, [
    colors2024,
    hasSetupCustomPassword,
    openManagePasswordSheetModal,
    openResetPasswordAndKeyringSheetModal,
    push,
    setVisible,
    styles.labelIcon,
    styles.rightRow,
  ]);

  const headerTitle =
    currentScreen === 'default'
      ? 'Wallet & Security'
      : WALLET_SECURITY_TITLES[currentScreen];

  const renderSubscreen = () => {
    switch (currentScreen) {
      case 'keychain-status':
        return <KeychainStatusContent />;
      case 'stored-password':
        return <StoredPasswordContent />;
      case 'keychain-auth':
        return <KeychainAuthPlaygroundContent />;
      default:
        return null;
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
      {currentScreen === 'default' ? (
        <DevKitsListScroll>
          {items.map((item, idx) => (
            <DevKitsItem
              {...item}
              key={`wallet-lock-${item.label}`}
              itemIndex={idx}
            />
          ))}
        </DevKitsListScroll>
      ) : (
        <DevKitsSubscreenView>{renderSubscreen()}</DevKitsSubscreenView>
      )}
    </DevKitsSheet>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  labelIcon: {
    width: 18,
    height: 18,
    color: colors2024['neutral-body'],
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
}));

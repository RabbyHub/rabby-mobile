import { FooterButtonScreenContainer } from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { toast } from '@/components2024/Toast';
import type { Chain, CHAINS_ENUM } from '@/constant/chains';
import { useThemeTurbo } from '@/hooks/theme';
import { findChainByID } from '@/utils/chain';
import { navigationRef } from '@/utils/navigation';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { ReceiveAddressCard } from '@/components2024/ReceiveAddressCard';
import { createGetStylesTurbo } from '@/utils/styles';
import { ellipsisAddress } from '@/utils/address';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import Clipboard from '@react-native-clipboard/clipboard';
import { useIsFocused, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, ScrollView } from 'react-native';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { trigger } from 'react-native-haptic-feedback';
import { default as RcIconMCopy } from '@/assets2024/icons/address/mcopy-cc.svg';
import { FooterButtonGroup } from '@/components2024/FooterButtonGroup';
import { useSafeSetNavigationOptions } from '@/components/AppStatusBar';
import { default as RcIconEyeCC } from '@/assets/icons/receive/eye-cc.svg';
import { default as RcIconEyeCloseCC } from '@/assets/icons/receive/eye-close-cc.svg';
import { useGnosisNetworks } from '@/hooks/gnosis/useGnosisNetworks';
import { GetNestedScreenRouteProp } from '@/navigation-type';
import { Text } from '@/components/Typography';
import { BackupReminderCard } from '@/components2024/BackupReminderCard';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import { useBackupReminder } from '@/hooks/account';
import {
  OfflineChainNotify,
  useOfflineChain,
} from '@/screens/Home/components/OfflineChainNotify';
import { rateGuideLastExposureState } from '@/components/RateModal/hooks';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import { MODAL_GATE_IDS } from '@/utils/modalGate';

function formatSafeAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Route-level header content for the receive page.
 *
 * The row used to compensate for the native title slot (width - 100 and a 65pt
 * trailing pad). The JS header owns its own slots, so it renders the row at its
 * natural width and the eye toggle publishes `showName` through route params.
 */
export function ReceiveHeaderTitle({
  account,
  showName,
  onToggleShowName,
}: {
  account?: {
    type?: string;
    address?: string;
    aliasName?: string;
  } | null;
  showName: boolean;
  onToggleShowName: () => void;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.headerTitle}>
      {showName ? (
        <>
          <WalletIcon
            type={account?.type as KEYRING_TYPE}
            address={account?.address}
            width={styles.walletIcon.width}
            height={styles.walletIcon.height}
            style={styles.walletIcon}
          />
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.titleText}>
            {account?.aliasName || ellipsisAddress(account?.address || '')}
          </Text>
        </>
      ) : (
        <Text style={styles.titleText}>******</Text>
      )}
      <CustomTouchableOpacity
        as="RNGHTouchableOpacity"
        style={styles.eyeButton}
        hitSlop={{ left: 14, right: 14 }}
        onPress={onToggleShowName}>
        {showName ? (
          <RcIconEyeCC
            width={16}
            height={16}
            color={colorsTurbo['neutral-title-1']}
          />
        ) : (
          <RcIconEyeCloseCC
            width={16}
            height={16}
            color={colorsTurbo['neutral-title-1']}
          />
        )}
      </CustomTouchableOpacity>
    </View>
  );
}

function ReceiveScreen(): JSX.Element {
  const [selectedChain, setSelectedChain] = useState<CHAINS_ENUM | null>(null);
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const regressionScenario = useRegressionScenario<'Receive'>();

  const route =
    useRoute<
      GetNestedScreenRouteProp<'TransactionNavigatorParamList', 'Receive'>
    >();

  const account = route.params.account;
  const isFocused = useIsFocused();

  const isSafe = useMemo(() => {
    return account?.type === KEYRING_TYPE.GnosisKeyring;
  }, [account]);
  const { data: safeNetworks } = useGnosisNetworks({
    address: isSafe ? account?.address : undefined,
    active: isFocused,
  });
  const safeChains = useMemo(() => {
    if (!safeNetworks || safeNetworks.length <= 0) {
      return [];
    }
    const chains: Chain[] = [];
    for (let i = 0; i < safeNetworks.length; i++) {
      const chain = findChainByID(Number(safeNetworks[i]));
      if (chain) {
        chains.push(chain);
      }
    }
    return chains;
  }, [safeNetworks]);

  const isWatchMode = useMemo(
    () => account?.type === KEYRING_CLASS.WATCH,
    [account?.type],
  );
  const [isShowWatchModeModal, setIsShowWatchModeModal] = useState(isWatchMode);

  const { navigation } = useSafeSetNavigationOptions();

  // The eye toggle lives in the route-level header and publishes this param.
  const showName = route.params?.showName ?? true;

  // Backup reminder logic
  const needsBackupReminder = useBackupReminder(account);
  const offlineChainData = useOfflineChain();
  const txCount = rateGuideLastExposureState(state => state.txCount);
  // Mirrors the render conditions of the two notices above the QR card.
  const hasTopNotice =
    needsBackupReminder ||
    (txCount > 0 &&
      !!offlineChainData.displayWillClosedChain &&
      !!offlineChainData.offlineChainInfo);

  // Publish the eye-toggle state so the route-level header can render it.
  useEffect(() => {
    navigation.setParams({ showName });
  }, [navigation, showName]);

  useEffect(() => {
    // force disapper when not watch address
    if (!isWatchMode) {
      setIsShowWatchModeModal(false);
    }
  }, [isWatchMode]);

  useEffect(() => {
    if (
      !regressionScenario.active ||
      regressionScenario.scenario !== 'send-receive' ||
      !account?.address ||
      isShowWatchModeModal
    ) {
      return;
    }

    if (!regressionScenario.claimOnce('receive-address-ready')) {
      return;
    }

    regressionScenario.report('assertion', {
      assertion: 'receive-address-ready',
      passed: true,
      address: formatSafeAddress(account.address),
      chain: selectedChain || 'all-evm',
      hasQr: true,
    });
  }, [
    account?.address,
    isShowWatchModeModal,
    regressionScenario,
    selectedChain,
  ]);

  // Only the entry chain should seed the selector. `showName` (the header eye
  // toggle) lives in the same params object, so depending on the whole object
  // would restore the original chain every time the address is hidden/shown.
  const entryChainEnum = route.params?.chainEnum;

  useEffect(() => {
    if (entryChainEnum) {
      setSelectedChain(entryChainEnum);
    }
  }, [entryChainEnum]);

  useEffect(() => {
    if (
      isSafe &&
      safeNetworks &&
      selectedChain &&
      !safeChains.some(chain => chain.enum === selectedChain)
    ) {
      setSelectedChain(null);
    }
  }, [isSafe, safeNetworks, safeChains, selectedChain]);

  const copyAddress = useCallback(() => {
    Clipboard.setString(account?.address || '');
  }, [account?.address]);

  const triggerLight = () => {
    trigger('impactLight', {
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    });
  };

  const navBack = useCallback(() => {
    const nav = navigationRef.current;
    if (nav?.canGoBack()) {
      nav.goBack();
    } else {
      navigationRef.resetRoot({
        index: 0,
        routes: [{ name: 'Root' }],
      });
    }
  }, []);

  const handleCopy = () => {
    if (isShowWatchModeModal) {
      return;
    }
    triggerLight();
    toast.success(t('global.copiedSuccessfully'));
    copyAddress();
  };

  return (
    <FooterButtonScreenContainer
      as="View"
      style={styles.screen}
      footerBottomOffset={48}
      buttonProps={{
        title: t('page.receive.copyAddress'),
        icon: <RcIconMCopy color={colorsTurbo['neutral-InvertHighlight']} />,
        onPress: handleCopy,
        disabled: isShowWatchModeModal,
      }}>
      <View style={styles.container}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollViewContent}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}>
          <View style={styles.receiveContainer}>
            {/* Offline Chain Notify */}
            {txCount > 0 && (
              <OfflineChainNotify
                data={offlineChainData}
                style={styles.offlineChainNotify}
              />
            )}

            {/* Backup Reminder Card */}
            <BackupReminderCard
              visible={needsBackupReminder}
              account={account}
              style={styles.backupReminderCard}
            />

            {/* Original QR Card */}
            <View
              style={[
                styles.qrCardWrapper,
                !hasTopNotice && styles.qrCardWrapperFirst,
              ]}>
              <ReceiveAddressCard
                account={account}
                selectedChain={selectedChain}
                onSelectChainChange={setSelectedChain}
                safeChains={safeChains}
                showAddress={showName}
                showQr={!isShowWatchModeModal}
                onCopy={handleCopy}
              />
            </View>
          </View>
        </ScrollView>

        <TrackedModal
          modalId={MODAL_GATE_IDS.receiveWatchMode}
          visible={isShowWatchModeModal}
          onRequestClose={() => {
            setIsShowWatchModeModal(false);
          }}
          transparent
          animationType="fade">
          <View style={styles.overlay}>
            <View
              style={styles.modalContent}
              onStartShouldSetResponder={() => true}>
              <Text style={styles.alertModalText}>
                {t('page.receive.watchModeAlert')}
              </Text>
              <FooterButtonGroup
                style={styles.btns}
                onCancel={navBack}
                onConfirm={() => {
                  setIsShowWatchModeModal(false);
                }}
              />
            </View>
          </View>
        </TrackedModal>
      </View>
    </FooterButtonScreenContainer>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  // Resolved per style build so a fold/rotation is picked up; a module-level
  // constant would freeze the value from the first import.
  return {
    headerTitle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      // The width and the native back-item correction are applied per render
      // (see headerTitle) so they can follow the foldable posture.
    },
    screen: {
      backgroundColor: colorsTurbo['neutral-bg-0'],
    },
    container: {
      flex: 1,
      alignItems: 'center',
    },
    scrollView: {
      flex: 1,
      width: '100%',
    },
    scrollViewContent: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'flex-start',
    },
    receiveContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      paddingTop: 0,
      width: '100%',
    },
    offlineChainNotify: {
      marginHorizontal: 0,
      marginBottom: 12,
      marginTop: 8,
      width: '100%',
    },
    // 24 + 12 gives the design's 36px side gap for the QR card only.
    qrCardWrapper: {
      width: '100%',
      paddingHorizontal: 12,
    },
    // Design gap between the header and the QR card when no notice is shown.
    qrCardWrapperFirst: {
      marginTop: 40,
    },
    // Backup Reminder Card styles
    backupReminderCard: {
      marginHorizontal: 0,
      marginBottom: 16,
      marginTop: 8,
      width: '100%',
    },
    overlay: {
      backgroundColor: 'rgba(0,0,0,0.8)',
      height: '100%',
      justifyContent: 'center',
    },
    modalContent: {
      borderRadius: 20,
      borderCurve: 'continuous',
      backgroundColor: colorsTurbo['neutral-bg-1'],
      boxShadow: '0 20 20 0 rgba(45, 48, 51, 0.16)',
      borderWidth: 1,
      borderColor: colorsTurbo['neutral-line'],
      marginHorizontal: 20,
      paddingHorizontal: 20,
      paddingVertical: 30,
    },
    btns: {
      padding: 0,
      marginTop: 30,
    },
    alertModalText: {
      fontSize: 18,
      lineHeight: 22,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
      textAlign: 'center',
      color: colorsTurbo['neutral-title-1'],
    },
    accountBox: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 9,
      gap: 8,
    },
    titleText: {
      flexShrink: 1,
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 18,
      lineHeight: 22,
      fontWeight: '700',
      flexWrap: 'nowrap',
    },
    walletIcon: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderCurve: 'continuous',
    },
    // Inline-header button target: fill the header row vertically, comfortable
    // width. The 16pt eye hugs the title text (left-aligned) and the extra width
    // becomes a ~44x56 tap area on its right, so no negative-margin compensation
    // is needed.
    eyeButton: {
      // The native stack bar content is 44pt; using the 56pt custom-header
      // height here made the whole title row overflow and sit ~6pt lower than
      // the back control (QA 1423, iOS 26).
      height: 44,
      // Keep the layout width at the 16pt glyph so the centred title row is not
      // pushed left (QA 1424); the extra ~44x44 tap area comes from hitSlop on
      // the touchable instead of a wider layout box.
      alignItems: 'center',
      justifyContent: 'center',
    },
  };
});

export default ReceiveScreen;

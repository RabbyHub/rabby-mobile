import { FooterButtonScreenContainer } from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { toast } from '@/components2024/Toast';
import type { Chain, CHAINS_ENUM } from '@/constant/chains';
import { useTheme2024 } from '@/hooks/theme';
import { findChainByID } from '@/utils/chain';
import { navigationRef } from '@/utils/navigation';
import { ReceiveAddressCard } from '@/components2024/ReceiveAddressCard';
import { createGetStyles2024 } from '@/utils/styles';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import Clipboard from '@react-native-clipboard/clipboard';
import { useIsFocused, useRoute } from '@react-navigation/native';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { View, ScrollView } from 'react-native';
import { trigger } from 'react-native-haptic-feedback';
import { default as RcIconMCopy } from '@/assets2024/icons/address/mcopy-cc.svg';
import { FooterButtonGroup } from '@/components2024/FooterButtonGroup';
import { useSafeSetNavigationOptions } from '@/components/AppStatusBar';
import { useGnosisNetworks } from '@/hooks/gnosis/useGnosisNetworks';
import { switchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { GetNestedScreenRouteProp } from '@/navigation-type';
import { Text } from '@/components/Typography';
import { BackupReminderCard } from '@/components2024/BackupReminderCard';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import { useBackupReminder } from '@/hooks/account';
import {
  OfflineChainNotify,
  useOfflineChain,
} from '@/screens/Home/components/OfflineChainNotify';
import { getAccountIdentityKey } from '@/components/AccountSwitcher/accountSelectHelpers';
import { rateGuideLastExposureState } from '@/components/RateModal/hooks';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import type { Account } from '@/types/account';
import { isSameAccount } from '@/utils/isSameAccount';
import { MODAL_GATE_IDS } from '@/utils/modalGate';

function formatSafeAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function ReceiveScreen(): JSX.Element {
  const [selectedChain, setSelectedChain] = useState<CHAINS_ENUM | null>(null);
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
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
  const accountKey = useMemo(() => getAccountIdentityKey(account), [account]);
  // 记录已确认风险的观察地址 key，渲染期直接派生弹窗显隐，杜绝切址首帧漏显二维码
  const [confirmedWatchKey, setConfirmedWatchKey] = useState<string | null>(
    null,
  );
  const isShowWatchModeModal = isWatchMode && confirmedWatchKey !== accountKey;
  const prevAccountRef = useRef<Account | undefined>(account);
  const rollbackAccountRef = useRef<Account | null>(null);

  // 切向 Safe 且网络列表未返回或不含旧链时，渲染期同步屏蔽旧链，消除 1 帧闪现
  const effectiveSelectedChain =
    isSafe &&
    selectedChain &&
    !safeChains.some(chain => chain.enum === selectedChain)
      ? null
      : selectedChain;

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

  // 路由账户变更时同步 Receive 场景状态，保证跨入口和页内切址一致
  useEffect(() => {
    if (!account) {
      return;
    }
    switchSceneCurrentAccount('Receive', account).catch(() => undefined);
  }, [account, accountKey]);

  // 页内切址联动：切向 Safe 清空残留链，离开观察地址清掉确认态，切向未确认观察地址记录回退目标
  useEffect(() => {
    const prevAccount = prevAccountRef.current;
    if (getAccountIdentityKey(prevAccount) === accountKey) {
      return;
    }
    prevAccountRef.current = account;

    if (isSafe) {
      setSelectedChain(null);
    }

    if (!isWatchMode) {
      rollbackAccountRef.current = null;
      setConfirmedWatchKey(null);
      return;
    }

    if (confirmedWatchKey === accountKey) {
      rollbackAccountRef.current = null;
      return;
    }

    rollbackAccountRef.current =
      prevAccount && !isSameAccount(prevAccount, account) ? prevAccount : null;
  }, [account, accountKey, confirmedWatchKey, isSafe, isWatchMode]);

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
      chain: effectiveSelectedChain || 'all-evm',
      hasQr: true,
    });
  }, [
    account?.address,
    effectiveSelectedChain,
    isShowWatchModeModal,
    regressionScenario,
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

  const handleWatchModalCancel = useCallback(() => {
    const rollbackAccount = rollbackAccountRef.current;
    if (rollbackAccount) {
      rollbackAccountRef.current = null;
      navigation.setParams({ account: rollbackAccount });
      switchSceneCurrentAccount('Receive', rollbackAccount).catch(
        () => undefined,
      );
      return;
    }
    navBack();
  }, [navBack, navigation]);

  const handleWatchModalConfirm = useCallback(() => {
    rollbackAccountRef.current = null;
    setConfirmedWatchKey(accountKey);
  }, [accountKey]);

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
        icon: <RcIconMCopy color={colors2024['neutral-InvertHighlight']} />,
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
                selectedChain={effectiveSelectedChain}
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
          onRequestClose={handleWatchModalCancel}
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
                onCancel={handleWatchModalCancel}
                onConfirm={handleWatchModalConfirm}
              />
            </View>
          </View>
        </TrackedModal>
      </View>
    </FooterButtonScreenContainer>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => {
  return {
    screen: {
      backgroundColor: colors2024['neutral-bg-0'],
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
      backgroundColor: colors2024['neutral-bg-1'],
      boxShadow: '0 20 20 0 rgba(45, 48, 51, 0.16)',
      borderWidth: 1,
      borderColor: colors2024['neutral-line'],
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
      color: colors2024['neutral-title-1'],
    },
  };
});

export default ReceiveScreen;

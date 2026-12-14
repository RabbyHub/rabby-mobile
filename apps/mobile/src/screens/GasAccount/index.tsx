import { useRoute } from '@react-navigation/native';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { Text } from '@/components/Typography';
import { toast } from '@/components2024/Toast';
import IconGift from '@/assets2024/icons/gas-account/gift-01.svg';
import GasHeaderBg from '@/assets2024/images/gasAccount/gas-header-bg.png';
import {
  filterDirectlySignableAccounts,
  getAccountList,
} from '@/core/apis/account';
import { traceStartupDiagnostic } from '@/core/utils/startupDiagnostics';
import { useGasAccountEligibility } from '@/hooks/useGasAccountEligibility';
import { useFeatureActivationDiagnostics } from '@/hooks/useFeatureActivationDiagnostics';
import type { Account } from '@/core/startupServices/preference';
import { useThemeTurbo } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { formatUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { useMemoizedFn } from 'ahooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { GasAccountDepositPopup } from './components/GasAccountDepositPopup';
import { GasAccountLoginPopup } from './components/GasAccountLoginPopup';
import { GasAccountHeader } from './components/HeaderRight';
import { WithDrawPopup } from './components/WithDrawPopup';
import { useGasAccountBalanceWithPendingHardware } from './hooks/useGasAccountBalanceWithPendingHardware';
import { storeApiGasAccount, useGasAccountLoginVisible } from './hooks/atom';
import NormalScreenContainer from '@/components2024/ScreenContainer/NormalScreenContainer';
import { GasAccountEmptyState } from './components/GasAccountEmptyState';
import { getGasAccountEmptyStatePrimaryMode } from './components/GasAccountEmptyState.utils';
import { GasAccountUserState } from './components/GasAccountUserState';
import { useGasAccountHistorySummary, useGasAccountMethods } from './hooks';
import { withGasAccountService } from './gasAccountServiceDependencies';
import { useGasAccountScreenActivation } from './hooks/useGasAccountScreenActivation';

const traceGasAccount = (event: string, data: Record<string, unknown> = {}) => {
  traceStartupDiagnostic('gas-account', event, data);
};

const GasAccountScreenContent = () => {
  const renderStartedAt = Date.now();
  const renderSeqRef = useRef(0);
  useFeatureActivationDiagnostics('gas-account');

  const { t } = useTranslation();
  const [depositState, setDepositState] = useState<{
    isOpen?: boolean;
    type?: 'token' | 'pay';
  }>({
    isOpen: false,
  });
  const [showWithdraw, setShowWithdraw] = useState(false);
  const route =
    useRoute<
      GetNestedScreenRouteProp<'TransactionNavigatorParamList', 'GasAccount'>
    >();

  // The route-level header bumps this timestamp when its withdraw action is
  // tapped; the modal itself stays screen-owned.
  useEffect(() => {
    if (route.params?.openWithdrawAt) {
      setShowWithdraw(true);
    }
  }, [route.params?.openWithdrawAt]);
  const [loginVisible, setLoginVisible] = useGasAccountLoginVisible();
  const [emptyStateLoading, setEmptyStateLoading] = useState(false);

  const { styles, isLight } = useThemeTurbo({
    getStyle: getStyles,
  });
  const { safeOffHeader } = useSafeSizes();
  const {
    isLogin,
    gasAccount,
    runFetchGasAccountInfo,
    pendingHardwareAccount,
    pendingHardwareAddress,
    refreshPendingHardwareGasAccountInfo,
    displayBalance: gasBalance,
    isDisplayBalanceLoading,
  } = useGasAccountBalanceWithPendingHardware();
  const historySummary = useGasAccountHistorySummary();

  const { login } = useGasAccountMethods();
  const { claimGift, currentEligibleAddress } = useGasAccountEligibility();
  useGasAccountScreenActivation({
    isLogin,
    hasPendingHardwareAccount: !!pendingHardwareAccount,
    pendingHardwareAddress,
    isDisplayBalanceLoading,
    refreshPendingHardwareBalance: refreshPendingHardwareGasAccountInfo,
  });

  const handleDeposit = useMemoizedFn((type?: 'token' | 'pay') => {
    setDepositState({
      isOpen: true,
      type,
    });
  });

  const withdrawable_balance = gasAccount?.account?.withdrawable_balance || 0;
  const nonWithdrawable_balance =
    gasAccount?.account?.non_withdrawable_balance || 0;
  const showEmptyState =
    (!isLogin && !pendingHardwareAccount) ||
    (isLogin &&
      !historySummary.loading &&
      gasBalance === 0 &&
      !historySummary.hasHistory);

  useEffect(() => {
    renderSeqRef.current += 1;
    traceGasAccount('screen_render_commit', {
      seq: renderSeqRef.current,
      renderCommitMs: Date.now() - renderStartedAt,
      isLogin,
      showEmptyState,
      historyLoading: historySummary.loading,
      hasHistory: historySummary.hasHistory,
      confirmedCount: historySummary.confirmedCount,
      rechargeCount: historySummary.rechargeCount,
      withdrawCount: historySummary.withdrawCount,
      isDisplayBalanceLoading,
      hasGasBalance: gasBalance > 0,
    });
  });
  const emptyStatePrimaryMode = getGasAccountEmptyStatePrimaryMode({
    isLogin,
    hasPendingHardwareAccount: !!pendingHardwareAccount,
    hasEligibleGiftAddress: !!currentEligibleAddress?.isEligible,
  });

  const handleEmptyStatePrimaryPress = useMemoizedFn(async () => {
    if (emptyStateLoading) {
      return;
    }

    if (
      emptyStatePrimaryMode === 'claimGift' &&
      currentEligibleAddress?.isEligible
    ) {
      setEmptyStateLoading(true);
      try {
        await claimGift(currentEligibleAddress.address);
        await runFetchGasAccountInfo();
        await storeApiGasAccount.refreshHistory({
          reason: 'gift_claimed',
          revalidateIfInFlight: true,
        });
      } catch (error) {
        console.error('handleEmptyStatePrimaryPress claimGift error', error);
        toast.error(t('page.gasAccount.loginFailed'));
      } finally {
        setEmptyStateLoading(false);
      }
      return;
    }

    handleDeposit();
  });

  const ensurePayGasAccountAddress = useMemoizedFn(async () => {
    if (gasAccount?.account?.id) {
      return gasAccount.account.id;
    }

    const { sortedAccounts } = await getAccountList({ filter: 'onlyMine' });
    const directlySignableAccounts =
      filterDirectlySignableAccounts(sortedAccounts);
    const targetAccount =
      directlySignableAccounts[0] || (sortedAccounts[0] as Account | undefined);

    if (!targetAccount) {
      throw new Error('No directly signable account available');
    }

    await login(targetAccount);
    const latest = await runFetchGasAccountInfo();
    await storeApiGasAccount.refreshHistory({
      reason: 'login_for_deposit',
      revalidateIfInFlight: true,
    });
    return latest?.account?.id || targetAccount.address;
  });

  const handleOldUserStatePrimaryPress = useMemoizedFn(async () => {
    if (emptyStateLoading) {
      return;
    }

    if (!isLogin && pendingHardwareAccount) {
      setEmptyStateLoading(true);
      try {
        await login(pendingHardwareAccount as Account);
        await runFetchGasAccountInfo();
        await storeApiGasAccount.refreshHistory({
          reason: 'pending_hardware_login',
          revalidateIfInFlight: true,
        });
        toast.success(t('page.gasAccount.loginSuccess'));
      } catch (error) {
        console.error('handleOldUserStatePrimaryPress error', error);
        toast.error(t('page.gasAccount.loginFailed'));
      } finally {
        setEmptyStateLoading(false);
      }
      return;
    }

    handleDeposit();
  });

  const emptyStatePrimaryContent = useMemo(() => {
    if (
      emptyStatePrimaryMode !== 'claimGift' ||
      !currentEligibleAddress?.isEligible
    ) {
      return undefined;
    }

    return (
      <View style={styles.giftPrimaryButtonContent}>
        <IconGift width={18} height={18} />
        <Text style={styles.giftPrimaryButtonText}>
          {`Claim ${formatUsdValue(
            currentEligibleAddress.giftUsdValue,
          )} Free Gas`}
        </Text>
      </View>
    );
  }, [
    currentEligibleAddress?.giftUsdValue,
    currentEligibleAddress?.isEligible,
    emptyStatePrimaryMode,
    styles.giftPrimaryButtonContent,
    styles.giftPrimaryButtonText,
  ]);

  return (
    <NormalScreenContainer
      type={isLight ? 'bg0' : 'bg1'}
      bgImageSource={GasHeaderBg}
      bgImageResizeMode="cover"
      bgImageHeight={safeOffHeader + 64}>
      {showEmptyState ? (
        <GasAccountEmptyState
          primaryLoading={emptyStateLoading}
          onPrimaryPress={handleEmptyStatePrimaryPress}
          primaryType={
            emptyStatePrimaryMode === 'claimGift' ? 'success' : 'primary'
          }
          primaryContent={emptyStatePrimaryContent}
          primaryContainerStyle={
            emptyStatePrimaryMode === 'claimGift'
              ? styles.giftPrimaryButtonContainer
              : undefined
          }
        />
      ) : (
        <GasAccountUserState
          balance={gasBalance}
          onDepositPress={handleOldUserStatePrimaryPress}
          isLoading={emptyStateLoading}
        />
      )}

      {depositState.isOpen ? (
        <GasAccountDepositPopup
          visible={depositState.isOpen}
          type={depositState.type}
          gasAccountAddress={gasAccount?.account?.id}
          onEnsurePayGasAccountAddress={ensurePayGasAccountAddress}
          onDeposit={async () => {
            setDepositState({
              isOpen: false,
            });
            await storeApiGasAccount.refreshHistory({
              reason: 'deposit_submitted',
              revalidateIfInFlight: true,
            });
            await runFetchGasAccountInfo();
            toast.success(t('page.gasAccount.depositSubmitted'), {
              position: toast.positions.CENTER,
            });
          }}
          onClose={() => {
            setDepositState({
              isOpen: false,
            });
          }}
        />
      ) : null}

      <WithDrawPopup
        visible={showWithdraw}
        balance={withdrawable_balance}
        nonWithdrawableBalance={nonWithdrawable_balance}
        onCancel={() => setShowWithdraw(false)}
      />

      <GasAccountLoginPopup
        visible={loginVisible}
        onClose={() => {
          setLoginVisible(false);
        }}
        onLogin={async () => {
          await storeApiGasAccount.refreshHistory({
            reason: 'login_popup',
            revalidateIfInFlight: true,
          });
          await runFetchGasAccountInfo();
          setLoginVisible(false);
        }}
      />
    </NormalScreenContainer>
  );
};

export const GasAccountScreen = withGasAccountService(GasAccountScreenContent, {
  fallback: <View />,
});

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  giftPrimaryButtonContainer: {
    shadowColor: colorsTurbo['brand-default'],
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: {
      width: 0,
      height: 8,
    },
  },
  giftPrimaryButtonText: {
    color: colorsTurbo['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 22,
  },
  giftPrimaryButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
}));

import React, { useState } from 'react';

import { useTranslation } from 'react-i18next';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

import { ThemeColorsTurbo } from '@/constant/theme';
import { TouchableOpacity } from 'react-native';
import { GasAccountCheckResult } from '@rabby-wallet/rabby-api/dist/types';
import { GasAccountDepositTipPopup } from '@/screens/GasAccount/components/GasAccountDepositTipPopup';
import { Text } from '@/components/Typography';
import { GasAccountTopUpWaitCallback } from '@/screens/GasAccount/components/topUpContinuation';
import { formatUsdValue } from '@/utils/number';
import { toast } from '@/components2024/Toast';
import { usePendingHardwareGasAccountLogin } from './usePendingHardwareGasAccountLogin';
import { useGasAccountBalance } from './useGasAccountBalance';
import { setGasAccountDepositFlowActive } from '@/screens/GasAccount/utils/depositFlowRuntime';
import { dismissKeyboard } from '@/utils/keyboard';
import { FooterTip } from '../FooterTip';

type ActionButton = {
  text: string;
  onPress?: () => void;
  disabled: boolean;
};

export const GasLessNotEnough: React.FC<{
  gasAccountCost?: GasAccountCheckResult;
  gasAccountAddress: string;
  onChangeGasAccount?: () => void;
  canGotoUseGasAccount?: boolean;
  canDepositUseGasAccount?: boolean;
  onDeposit?(): void;
  onWaitDepositResult?: GasAccountTopUpWaitCallback;
  onDepositPopupVisibleChange?: (visible: boolean) => void;
  nativeTokenInsufficient?: boolean;
  inShowMore?: boolean;
  fallbackDirectSignToOpenUI?: boolean;
}> = ({
  gasAccountCost,
  gasAccountAddress,
  onChangeGasAccount,
  canGotoUseGasAccount,
  canDepositUseGasAccount,
  onDeposit,
  onWaitDepositResult,
  onDepositPopupVisibleChange,
  nativeTokenInsufficient,
  fallbackDirectSignToOpenUI,
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });

  const [tipPopupVisible, setTipPopupVisible] = useState(false);
  const setDepositPopupVisible = (visible: boolean) => {
    setGasAccountDepositFlowActive(visible);
    setTipPopupVisible(visible);
    onDepositPopupVisibleChange?.(visible);
  };

  const gasAccountBalance = useGasAccountBalance(gasAccountAddress);

  const {
    shouldSignWithPendingHardware,
    pendingHardwareBrandLabel,
    isLoggingPendingHardware,
    handleSignWithPendingHardware,
  } = usePendingHardwareGasAccountLogin({
    enabled: !!nativeTokenInsufficient,
    gasAccountCost,
    currentGasAccountAddress: gasAccountAddress,
    onLoggedIn: onChangeGasAccount,
  });
  const signWithHardwareBrand =
    pendingHardwareBrandLabel ||
    t('page.nextComponent.addAddress.hardwareWallet');
  const signWithHardwareTip = t(
    'page.signFooterBar.gasAccount.signWithHardwareWalletToUse',
    {
      brand: signWithHardwareBrand,
    },
  );
  const notEnoughTip = t('page.signFooterBar.gasAccount.notEnough', {
    usd: formatUsdValue(gasAccountBalance),
  });
  const depositButton: ActionButton = {
    text: t('page.signFooterBar.gasAccount.deposit'),
    onPress: async () => {
      await dismissKeyboard();
      setDepositPopupVisible(true);
    },
    disabled: false,
  };
  const switchGasAccountButton: ActionButton = {
    text: t('page.signFooterBar.gasAccount.useGasAccount'),
    onPress: onChangeGasAccount,
    disabled: false,
  };

  const tipText = shouldSignWithPendingHardware
    ? signWithHardwareTip
    : canDepositUseGasAccount
    ? notEnoughTip
    : t('page.signFooterBar.gasless.notEnough');

  let button: ActionButton | null = null;
  if (shouldSignWithPendingHardware) {
    button = {
      text: t('page.signFooterBar.signAndSubmitButton'),
      onPress: handleSignWithPendingHardware,
      disabled: isLoggingPendingHardware,
    };
  } else if (canDepositUseGasAccount) {
    button = depositButton;
  } else if (canGotoUseGasAccount) {
    button = switchGasAccountButton;
  }

  return (
    <>
      <FooterTip
        message={tipText}
        neutral={shouldSignWithPendingHardware}
        action={
          button ? (
            <TouchableOpacity
              style={styles.gasAccountBtn}
              disabled={button.disabled}
              onPress={button.onPress}>
              <Text style={styles.gasAccountTipBtnText}>{button.text}</Text>
            </TouchableOpacity>
          ) : null
        }
      />
      <GasAccountDepositTipPopup
        disableL2Deposit
        gasAccountAddress={gasAccountAddress}
        visible={tipPopupVisible}
        onClose={() => {
          setDepositPopupVisible(false);
        }}
        onDeposit={() => {
          setDepositPopupVisible(false);
          onDeposit?.();
        }}
        onWaitDepositResult={async result => {
          toast.success(t('page.gasAccount.depositSuccess'));
          setDepositPopupVisible(false);
          await onWaitDepositResult?.(result);
        }}
        minDepositPrice={gasAccountCost?.gas_account_cost?.total_cost}
        fallbackDirectSignToOpenUI={fallbackDirectSignToOpenUI}
      />
    </>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => {
  return {
    gasAccountBtn: {
      justifyContent: 'center',
      alignItems: 'center',
      minWidth: 72,
      height: 28,
      backgroundColor: colorsTurbo['brand-default'],
      borderRadius: 6,
      borderCurve: 'continuous',
      flexShrink: 0,
      paddingHorizontal: 12,
    },
    gasAccountTipBtnText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      fontStyle: 'normal',
      fontWeight: '700',
      color: isLight
        ? ThemeColorsTurbo.dark['neutral-title-1']
        : ThemeColorsTurbo.light['neutral-title-1'],
      lineHeight: 16,
    },
  };
});

import { isApprovalProcessDisabled } from './securityGate';
import { INTERNAL_REQUEST_ORIGIN, INTERNAL_REQUEST_SESSION } from '@/constant';
import type { Chain } from '@/constant/chains';
import { SecurityEngineLevel } from '@/constant/security';
import type { AppColors2024Variants } from '@/constant/theme';
import { getDappSnapshot } from '@/core/serviceApi/dapp';
import type { DappInfo } from '@/core/services/dappService';
import type { Account } from '@/core/startupServices/preference';
import { useGetBinaryMode, useTheme2024 } from '@/hooks/theme';
import type { GasAccountCheckResult } from '@rabby-wallet/rabby-api/dist/types';
import type { Result } from '@rabby-wallet/rabby-security-engine';
import { Level } from '@rabby-wallet/rabby-security-engine/dist/rules';
import React, { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useApprovalSecurityEngine } from '../../hooks/useApprovalSecurityEngine';
import { AccountInfo } from './AccountInfo';
import type { Props as ActionGroupProps } from './ActionGroup';
import { ActionGroup } from './ActionGroup';
import { GasAccountTips } from './GasLessComponents/GasAccountTips';
import { GasLessNotEnough } from './GasLessComponents/GasLessNotEnough';
import type { GasLessConfig } from './GasLessComponents';
import { GasLessActivityToSign } from './GasLessComponents/GasLessActivityToSign';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { Text } from '@/components/Typography';
import { shouldUseLegacyApprovalFooterAutoSwitch } from '../TxComponents/GasSelector/approvalGasDisplay';
import type { GasAccountTopUpWaitCallback } from '@/screens/GasAccount/components/topUpContinuation';
import {
  BOTTOM_BUTTON_BOTTOM_OFFSET,
  BOTTOM_BUTTON_TOP_OFFSET,
} from '@/constant/layout';
import type { AppColorsVariants } from '@/utils/styles';

interface Props extends Omit<ActionGroupProps, 'account'> {
  isSwap?: boolean;
  chain?: Chain;
  gnosisAccount?: Account;
  account: Account;
  securityLevel?: Level;
  origin?: string;
  originLogo?: string;
  hasUnProcessSecurityResult?: boolean;
  securityBlocked?: boolean;
  hasShadow?: boolean;
  isTestnet?: boolean;
  engineResults?: Result[];
  onIgnoreAllRules(): void;
  useGasLess?: boolean;
  showGasLess?: boolean;
  enableGasLess?: () => void;
  canUseGasLess?: boolean;
  gasLessFailedReason?: string;
  isWatchAddr?: boolean;
  Header?: React.ReactNode;
  gasLessConfig?: GasLessConfig;
  isGasNotEnough?: boolean;
  gasMethod?: 'native' | 'gasAccount';
  gasAccountCost?: GasAccountCheckResult;
  onChangeGasAccount?: () => void;
  isWalletConnect?: boolean;
  gasAccountCanPay?: boolean;
  noCustomRPC?: boolean;
  canGotoUseGasAccount?: boolean;
  canDepositUseGasAccount?: boolean;
  disableGasAccountDeposit?: boolean;
  rejectApproval?(): void;
  onDeposit?(): void;
  onWaitDepositResult?: GasAccountTopUpWaitCallback;
  gasAccountAddress?: string;
  isFirstGasCostLoading?: boolean;
  isFirstGasLessLoading?: boolean;
  topPadding?: number;
}

const getStyles = (
  colors: AppColorsVariants,
  colors2024: AppColors2024Variants,
) =>
  StyleSheet.create({
    wrapper: {
      paddingHorizontal: 20,
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingBottom: BOTTOM_BUTTON_BOTTOM_OFFSET,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-bg-1'],
      position: 'relative',
      // shadow
      shadowColor: colors['neutral-line'],
      shadowOffset: {
        width: 0,
        height: 6,
      },
      shadowOpacity: 0.5,
      shadowRadius: 16,

      elevation: 12,
    },
    dappIconWrapper: {
      position: 'relative',
      marginRight: 8,
    },
    dappIcon: {
      width: 24,
      height: 24,
      borderRadius: 4,
      borderCurve: 'continuous',
    },
    chainLogo: {
      width: 14,
      height: 14,
      borderRadius: 100,
      borderCurve: 'continuous',
      position: 'absolute',
      bottom: -5,
      right: -5,
    },
    requestOrigin: {
      height: 30,
      fontWeight: '500',
      fontSize: 13,
      lineHeight: 15,
      color: colors['neutral-foot'],
      paddingBottom: 12,
      position: 'relative',
      marginBottom: 12,
      display: 'flex',
      alignItems: 'center',
      flexDirection: 'row',
    },
    requestOriginBorder: {
      position: 'absolute',
      bottom: 0,
      left: -20,
      right: -20,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors['neutral-line'],
    },
    origin: {
      color: colors['neutral-title-1'],
      flex: 1,
      overflow: 'hidden',
      // textOverflow: 'ellipsis',
      // whiteSpace: 'nowrap',
      fontSize: 15,
      lineHeight: 18,
    },
    right: {
      fontSize: 12,
      lineHeight: 14,
      color: colors['neutral-foot'],
    },
    securityLevelTip: {
      marginTop: 10,
      borderRadius: 4,
      borderCurve: 'continuous',
      paddingVertical: 6,
      paddingHorizontal: 8,
      display: 'flex',
      position: 'relative',
      flexDirection: 'row',
    },
    securityLevelTipText: {
      fontWeight: '500',
      fontSize: 13,
      lineHeight: 15,
    },
    securityLevelTipMessage: {
      flex: 1,
    },
    ignoreAllText: {
      fontSize: 13,
      fontWeight: '500',
      textDecorationLine: 'underline',
    },
    iconLevel: {
      width: 14,
      height: 14,
      marginRight: 6,
    },
    securityLevelTag: {
      marginTop: -15,
    },
    container: {
      position: 'relative',
    },
  });

const getSecurityLevelTipColor = (colors: AppColorsVariants) => ({
  [Level.FORBIDDEN]: {
    bg: colors['red-light-2'],
    text: colors['red-dark'],
    icon: SecurityEngineLevel[Level.FORBIDDEN].icon,
  },
  [Level.DANGER]: {
    bg: colors['red-light'],
    text: colors['red-default'],
    icon: SecurityEngineLevel[Level.DANGER].icon,
  },
  [Level.WARNING]: {
    bg: colors['orange-light'],
    text: colors['orange-default'],
    icon: SecurityEngineLevel[Level.WARNING].icon,
  },
});

export const FooterBar: React.FC<Props> = ({
  origin,
  originLogo,
  gnosisAccount,
  account: currentAccount,
  securityLevel,
  engineResults = [],
  hasUnProcessSecurityResult,
  securityBlocked = false,
  hasShadow: _hasShadow = false,
  showGasLess = false,
  useGasLess = false,
  canUseGasLess = false,
  onIgnoreAllRules,
  enableGasLess,
  Header,
  gasLessFailedReason,
  isWatchAddr,
  gasLessConfig,
  gasAccountCost,
  gasMethod,
  onChangeGasAccount,
  isWalletConnect,
  gasAccountCanPay,
  noCustomRPC,
  canGotoUseGasAccount,
  canDepositUseGasAccount,
  disableGasAccountDeposit = false,
  onDeposit,
  onWaitDepositResult,
  gasAccountAddress,
  isFirstGasCostLoading,
  isFirstGasLessLoading,
  topPadding,
  ...props
}) => {
  const account = gnosisAccount || currentAccount;
  const [connectedSite, setConnectedSite] = React.useState<DappInfo | null>(
    null,
  );
  const { t } = useTranslation();
  const { colors2024, classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(
    () => getStyles(colors, colors2024),
    [colors, colors2024],
  );
  const SecurityLevelTipColor = getSecurityLevelTipColor(colors);

  const displayOrigin = useMemo(() => {
    if (origin === INTERNAL_REQUEST_ORIGIN) {
      return 'Rabby Wallet';
    }
    return origin;
  }, [origin]);

  const {
    rules,
    currentTx: { processedRules },
    ...apiApprovalSecurityEngine
  } = useApprovalSecurityEngine();

  // const currentChain = useMemo(() => {
  //   if (origin === INTERNAL_REQUEST_ORIGIN) {
  //     return props.chain || CHAINS.ETH;
  //   } else {
  //     if (!connectedSite) {
  //       return CHAINS.ETH;
  //     }
  //     return CHAINS[connectedSite.chainId];
  //   }
  // }, [props.chain, origin, connectedSite]);

  const engineResultMap = useMemo(() => {
    const map: Record<string, Result> = {};
    engineResults.forEach(item => {
      map[item.id] = item;
    });
    return map;
  }, [engineResults]);
  const currentSelectionGasNotEnough = !!props.isGasNotEnough;

  const payGasByGasAccount = gasMethod === 'gasAccount';

  const handleClickRule = (id: string) => {
    const rule = rules.find(item => item.id === id);
    if (!rule) {
      return;
    }
    const result = engineResultMap[id];
    apiApprovalSecurityEngine.openRuleDrawer({
      ruleConfig: rule,
      value: result?.value,
      level: result?.level,
      ignored: processedRules.includes(id),
    });
  };

  const init = async () => {
    apiApprovalSecurityEngine.init();
  };
  const binaryTheme = useGetBinaryMode();
  const isDarkTheme = binaryTheme === 'dark';

  useEffect(() => {
    if (origin) {
      const site = getDappSnapshot(origin);
      site && setConnectedSite(site);
    }
  }, [origin]);

  React.useEffect(() => {
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isSetGasMethodRef = useRef(false);
  useEffect(() => {
    if (!shouldUseLegacyApprovalFooterAutoSwitch()) {
      return;
    }
    if (isSetGasMethodRef.current) {
      return;
    }
    if (!isFirstGasCostLoading && !isFirstGasLessLoading) {
      isSetGasMethodRef.current = true;

      if (
        showGasLess &&
        currentSelectionGasNotEnough &&
        !canUseGasLess &&
        canGotoUseGasAccount
      ) {
        onChangeGasAccount?.();
      }
    }
  }, [
    canGotoUseGasAccount,
    canUseGasLess,
    currentSelectionGasNotEnough,
    isFirstGasCostLoading,
    isFirstGasLessLoading,
    onChangeGasAccount,
    showGasLess,
  ]);

  if (!account) {
    return null;
  }
  const Icon = securityLevel
    ? SecurityLevelTipColor[securityLevel].icon
    : undefined;

  const isInternalRequest = origin === INTERNAL_REQUEST_SESSION.origin;

  return (
    <View style={styles.container}>
      {/* {!isDarkTheme && hasShadow && <Shadow />} */}
      <View
        style={[
          styles.wrapper,
          topPadding !== undefined && { paddingTop: topPadding },
        ]}>
        {Header}

        {isFirstGasCostLoading || isFirstGasLessLoading ? null : (
          <>
            {showGasLess &&
            !payGasByGasAccount &&
            (!securityLevel || !hasUnProcessSecurityResult) ? (
              canUseGasLess ? (
                <GasLessActivityToSign
                  gasLessEnable={useGasLess}
                  handleFreeGas={() => {
                    enableGasLess?.();
                  }}
                  gasLessConfig={gasLessConfig}
                />
              ) : !currentSelectionGasNotEnough ||
                isWatchAddr ||
                account.type === KEYRING_TYPE.GnosisKeyring ? null : (
                <GasLessNotEnough
                  nativeTokenInsufficient={currentSelectionGasNotEnough}
                  canGotoUseGasAccount={canGotoUseGasAccount}
                  canDepositUseGasAccount={
                    disableGasAccountDeposit ? false : canDepositUseGasAccount
                  }
                  onChangeGasAccount={onChangeGasAccount}
                  gasAccountAddress={gasAccountAddress!}
                  gasAccountCost={gasAccountCost}
                  onDeposit={() => {
                    onDeposit?.();
                    onChangeGasAccount?.();
                  }}
                  onWaitDepositResult={async result => {
                    await onWaitDepositResult?.(result);
                    onChangeGasAccount?.();
                  }}
                  fallbackDirectSignToOpenUI
                />
              )
            ) : null}

            {payGasByGasAccount && !gasAccountCanPay ? (
              isWatchAddr ||
              account.type === KEYRING_TYPE.GnosisKeyring ? null : (
                <GasAccountTips
                  gasAccountAddress={gasAccountAddress!}
                  gasAccountCost={gasAccountCost}
                  onChangeGasAccount={onChangeGasAccount}
                  isWalletConnect={isWalletConnect}
                  noCustomRPC={noCustomRPC}
                  nativeTokenInsufficient={currentSelectionGasNotEnough}
                  onDeposit={onDeposit}
                  onWaitDepositResult={onWaitDepositResult}
                  disableDepositAction={disableGasAccountDeposit}
                  fallbackDirectSignToOpenUI
                />
              )
            ) : null}
          </>
        )}

        <AccountInfo
          chain={props.chain}
          account={account}
          isTestnet={props.isTestnet}
        />
        <ActionGroup
          account={account}
          gasLess={useGasLess && !payGasByGasAccount}
          {...props}
          disabledProcess={isApprovalProcessDisabled({
            securityBlocked,
            hasUnprocessedSecurityResult: !!hasUnProcessSecurityResult,
            payGasByGasAccount,
            gasAccountCanPay,
            useGasLess,
            disabledProcess: !!props.disabledProcess,
          })}
          enableTooltip={
            account.type === KEYRING_TYPE.WatchAddressKeyring
              ? true
              : payGasByGasAccount
              ? false
              : useGasLess
              ? false
              : props.enableTooltip
          }
          gasLessThemeColor={
            isDarkTheme ? gasLessConfig?.dark_color : gasLessConfig?.theme_color
          }
        />
        {securityLevel && hasUnProcessSecurityResult && (
          <View
            style={StyleSheet.flatten([
              styles.securityLevelTip,
              {
                backgroundColor: SecurityLevelTipColor[securityLevel].bg,
              },
            ])}>
            <Icon style={styles.iconLevel} />
            <Text
              style={StyleSheet.flatten([
                styles.securityLevelTipText,
                styles.securityLevelTipMessage,
                {
                  color: SecurityLevelTipColor[securityLevel].text,
                },
              ])}>
              {t('page.signFooterBar.processRiskAlert')}
            </Text>
            <TouchableOpacity onPress={onIgnoreAllRules}>
              <Text
                style={StyleSheet.flatten([
                  styles.securityLevelTipText,
                  styles.ignoreAllText,
                  {
                    color: SecurityLevelTipColor[securityLevel].text,
                  },
                ])}>
                {t('page.signFooterBar.ignoreAll')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};

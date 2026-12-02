import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SignRiskWarning } from '@/components/SignRiskWarning';
import { Text } from '@/components/Typography';
import { SignMainnetHeaderContent } from '@/components/Approval/components/TxComponents/GasSelector/SignMainnetGasSelectorHeader';
import { useTheme2024 } from '@/hooks/theme';
import { findChain } from '@/utils/chain';
import { canPayWithMiniSignGasAccount } from '../state/gasPaymentState';
import type { SignatureManager } from '../state/SignatureManager';
import { SignatureInstanceProvider } from '../state/SignatureInstanceContext';
import type { SignatureFlowState } from '../state/types';
import { useSignatureStoreOf } from '../state/useSignatureStore';
import {
  useDirectSignGasRow,
  type DirectSignGasTipsProps,
} from './useDirectSignGasRow';

type Props = {
  instance: SignatureManager;
  onRetry: () => void;
  highFeeConfirmation?: React.ComponentProps<typeof SignRiskWarning>;
  renderGasTips?: (tips: DirectSignGasTipsProps) => React.ReactNode;
};

function selectRow(state: SignatureFlowState) {
  const { ctx, status } = state;
  if (status === 'prefetch_failure') {
    return 'retry';
  }
  if (!ctx || status !== 'ready') {
    return 'hidden';
  }
  if (ctx.isBlocked) {
    return 'blocked';
  }
  if (ctx.txsCalc.length !== ctx.txs.length || !ctx.txsCalc.length) {
    return 'simulation';
  }
  if (
    ctx.gasFeeTooHigh ||
    (ctx.isGasNotEnough && !ctx.useGasless) ||
    (ctx.gasMethod === 'gasAccount' && !canPayWithMiniSignGasAccount(ctx))
  ) {
    return 'gas';
  }
  if (ctx.txsCalc.some(tx => !tx.preExecResult?.pre_exec?.success)) {
    return 'simulation';
  }
  if (ctx.disabledProcess && !ctx.gasPaymentPending) {
    return 'invalid';
  }
  return 'hidden';
}

function InlineGasSettings({
  instance,
  renderGasTips,
  onRetry,
  highFeeConfirmation,
}: Props) {
  const { t } = useTranslation();
  const { colors2024 } = useTheme2024();
  const { ctx } = instance.getState();
  const { gasSelectorHeaderProps, gasTips, showGasFeeTooHighTips } =
    useDirectSignGasRow({
      loading: false,
      chainServeId: findChain({ id: ctx?.chainId })?.serverId ?? '',
    });
  return (
    <View style={styles.settings}>
      {gasSelectorHeaderProps && (
        <SignMainnetHeaderContent {...gasSelectorHeaderProps} />
      )}
      {gasTips && renderGasTips?.(gasTips)}
      {showGasFeeTooHighTips ? (
        <Text style={{ color: colors2024['orange-default'] }}>
          {t('page.bridge.gasFeeTooHight')}
        </Text>
      ) : null}
      {highFeeConfirmation && <SignRiskWarning {...highFeeConfirmation} />}
      {ctx?.txsCalc.some(tx => !tx.preExecResult?.pre_exec?.success) ? (
        <InlineMessage
          onRetry={onRetry}
          message={t('page.signTx.swap.simulationFailed')}
        />
      ) : ctx?.isGasNotEnough &&
        ctx.disabledProcess &&
        !ctx.gasPaymentPending ? (
        <InlineMessage
          onRetry={onRetry}
          message={
            renderGasTips && gasTips
              ? undefined
              : t('page.signFooterBar.gasless.notEnough')
          }
        />
      ) : null}
    </View>
  );
}

function InlineMessage({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const { colors2024 } = useTheme2024();
  return (
    <View style={styles.messageRow}>
      {message && (
        <Text style={[styles.message, { color: colors2024['red-default'] }]}>
          {message}
        </Text>
      )}
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
          <Text style={{ color: colors2024['brand-default'] }}>
            {t('page.signFooterBar.resend')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export const DepositGasRow = (props: Props) => {
  const { instance, onRetry } = props;
  const { t } = useTranslation();
  const row = useSignatureStoreOf(instance, selectRow);
  if (row === 'hidden') {
    return null;
  }
  if (row === 'gas') {
    return (
      <SignatureInstanceProvider instance={instance}>
        <InlineGasSettings {...props} />
      </SignatureInstanceProvider>
    );
  }
  if (row === 'blocked') {
    return (
      <InlineMessage message={t('common.dialogs.blockedTransaction.content')} />
    );
  }
  const error = instance
    .getState()
    .ctx?.checkErrors?.find(e => e.level === 'forbidden' && e.code !== 3001);
  const message =
    row === 'invalid'
      ? error?.msg || t('page.sendToken.balanceError.insufficientBalance')
      : t('page.signTx.swap.simulationFailed');
  return <InlineMessage message={message} onRetry={onRetry} />;
};

const styles = StyleSheet.create({
  settings: { gap: 6 },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  message: { flex: 1 },
});

import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';
import { noop } from 'lodash';
import { DirectSignGasInfo } from '@/screens/Bridge/components/BridgeShowMore';
import { useThemeTurbo } from '@/hooks/theme';
import { findChain } from '@/utils/chain';
import { DirectSignGasInfoUI } from '@/screens/Bridge/components/DirectSignGasInfoUI';
import { resolveMiniSignSubmitGasMode } from '../state/gasPaymentState';
import type { SignatureManager } from '../state/SignatureManager';
import { SignatureInstanceProvider } from '../state/SignatureInstanceContext';
import type { SignatureFlowState } from '../state/types';
import { useSignatureStoreOf } from '../state/useSignatureStore';

type Props = {
  loading: boolean;
  hasCurrentGasResult: boolean;
  instance: SignatureManager;
  onRetry: () => void;
};

function StaticGasRow({
  sponsored = false,
  loading = false,
}: {
  sponsored?: boolean;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <DirectSignGasInfoUI
      label={t('page.transactions.detail.GasFee')}
      loading={loading}
      empty
      emptyText={sponsored ? `${t('page.swap.rabbyFee.free')} · $0` : '-'}
    />
  );
}

function InlineMessage({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const { colorsTurbo } = useThemeTurbo();
  return (
    <View style={styles.messageRow}>
      <Text style={[styles.message, { color: colorsTurbo['red-default'] }]}>
        {message}
      </Text>
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
          <Text style={{ color: colorsTurbo['brand-default'] }}>
            {t('page.signFooterBar.resend')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const selectPreparedState = (state: SignatureFlowState) =>
  state.status === 'ready' ||
  state.status === 'prefetching' ||
  state.status === 'prefetch_failure'
    ? state
    : undefined;

function PreparedDepositGasRow(props: Props) {
  const { instance, onRetry } = props;
  const { t } = useTranslation();
  const state = useSignatureStoreOf(instance, selectPreparedState);
  const ctx = state?.ctx;
  const ready = state?.status === 'ready' && !!ctx;
  const completeBatch =
    !!ctx?.txsCalc.length && ctx.txsCalc.length === ctx.txs.length;
  const blocked = ready && ctx.isBlocked;
  const estimated =
    ready && completeBatch && !blocked && !ctx.gasPaymentPending;
  const sponsored =
    estimated && resolveMiniSignSubmitGasMode(ctx) === 'gasless';
  const preparationFailed =
    state?.status === 'prefetch_failure' ||
    (ready &&
      !ctx.gasPaymentPending &&
      (!completeBatch ||
        ctx.txsCalc.some(tx => !tx.preExecResult?.pre_exec?.success)));
  let message: string | undefined;
  if (blocked) {
    message = t('common.dialogs.blockedTransaction.content');
  } else if (preparationFailed) {
    message = t('page.signTx.swap.simulationFailed');
  } else if (estimated && ctx.disabledProcess) {
    const forbidden = ctx.checkErrors?.find(
      e => e.level === 'forbidden' && e.code !== 3001,
    );
    if (
      forbidden ||
      sponsored ||
      (!ctx.isGasNotEnough && ctx.gasMethod !== 'gasAccount')
    ) {
      message =
        forbidden?.msg || t('page.sendToken.balanceError.insufficientBalance');
    }
  }

  return (
    <View style={styles.settings}>
      {estimated && !sponsored ? (
        <SignatureInstanceProvider instance={instance}>
          <DirectSignGasInfo
            supportDirectSign
            loading={false}
            chainServeId={findChain({ id: ctx.chainId })?.serverId ?? ''}
            openShowMore={noop}
          />
        </SignatureInstanceProvider>
      ) : (
        <StaticGasRow
          sponsored={sponsored}
          loading={
            state?.status === 'prefetching' ||
            (ready && !blocked && !!ctx.gasPaymentPending)
          }
        />
      )}
      {message && (
        <InlineMessage
          message={message}
          onRetry={preparationFailed && !blocked ? onRetry : undefined}
        />
      )}
    </View>
  );
}

export const DepositGasRow = (props: Props) =>
  props.hasCurrentGasResult ? (
    <PreparedDepositGasRow {...props} />
  ) : (
    <StaticGasRow loading={props.loading} />
  );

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

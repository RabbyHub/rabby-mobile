import React from 'react';
import { Image, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';
import { AssetAvatar } from '@/components/AssetAvatar';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { findChain } from '@/utils/chain';
import { formatTokenAmount } from '@/utils/number';
import { getTokenSymbol } from '@/utils/token';
import type { BridgeHistory } from '@rabby-wallet/rabby-api/dist/types';
import type { BridgeTxHistoryItem } from '@/core/services/transactionHistory';
import { BridgeStatusIcon } from '@/screens/Bridge/components/BridgeStatusIcon';
import { useBridgeStatus } from '@/screens/Bridge/hooks/useBridgeStatus';
import { ExchangeIcon } from './ExchangeIcon';

type Props = {
  data: BridgeHistory;
  local?: BridgeTxHistoryItem;
  recentShowTime?: number;
  onPress?: () => void;
  enabled?: boolean;
};

export function BridgeHistoryItem({
  data,
  local,
  onPress,
  enabled = true,
}: Props) {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const status = useBridgeStatus(
    { address: '', history: data, local },
    enabled,
  );
  const sourceFailed = status.scene === 'sourceFailed';
  const sourceSent = status.scene !== 'sourcePending' && !sourceFailed;
  const received = status.completed || status.refunded;
  const fromAmount = data.actual?.pay_token_amount ?? status.fromAmount;
  const actualReceiveAmount =
    data.actual?.receive_token_amount ?? local?.actualToAmount;
  const actualReceiveToken = data.to_actual_token?.id
    ? data.to_actual_token
    : local?.actualToToken;
  const receiveToken =
    actualReceiveAmount != null && actualReceiveToken?.id
      ? actualReceiveToken
      : sourceFailed
      ? status.fromToken
      : status.completed
      ? status.receiveToken
      : status.toToken;
  const receiveAmount =
    actualReceiveAmount ??
    (sourceFailed
      ? fromAmount
      : status.completed
      ? status.receiveAmount
      : status.toAmount);
  const mark = status.failed
    ? 'failed'
    : status.completed
    ? 'completed'
    : status.scene === 'destDelayed'
    ? 'pending'
    : 'processing';
  const fromChain = findChain({ serverId: status.fromToken?.chain });
  const toChain = findChain({ serverId: status.toToken?.chain });
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.8}
      onPress={onPress}
      style={styles.card}>
      {(sourceFailed || status.refunded) && (
        <View style={styles.refund}>
          <Text style={styles.refundText}>
            {t('page.bridge.status.refund')}
          </Text>
        </View>
      )}
      <View>
        <ExchangeIcon
          leftIcon={<AssetAvatar logo={status.fromToken?.logo_url} size={32} />}
          rightIcon={<AssetAvatar logo={status.toToken?.logo_url} size={32} />}
        />
      </View>
      <View style={styles.content}>
        <View style={styles.row}>
          <View style={styles.heading}>
            <Text style={styles.title}>
              {t(
                status.completed
                  ? 'page.bridge.status.bridged'
                  : 'page.bridge.title',
              )}
            </Text>
            <BridgeStatusIcon status={mark} size={18} enabled={enabled} />
          </View>
          <Text
            numberOfLines={1}
            style={[styles.amount, sourceSent && styles.sent]}>
            -{formatTokenAmount(fromAmount)} {getTokenSymbol(status.fromToken)}
          </Text>
        </View>
        <View style={styles.row}>
          <View style={styles.route}>
            <Image source={{ uri: fromChain?.logo }} style={styles.chain} />
            <Text style={styles.routeArrow}>→</Text>
            <Image source={{ uri: toChain?.logo }} style={styles.chain} />
            <Text style={styles.divider}>|</Text>
            <Image
              source={{ uri: data.aggregator.logo_url }}
              style={styles.chain}
            />
            <Text numberOfLines={1} style={styles.aggregator}>
              {data.aggregator.name}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            style={[styles.amount, received && styles.received]}>
            +
            {actualReceiveAmount == null && !status.completed && !sourceFailed
              ? '≈'
              : ''}
            {formatTokenAmount(receiveAmount)} {getTokenSymbol(receiveToken)}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  card: {
    height: 74,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 14,
    paddingLeft: 12,
    paddingRight: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  content: { flex: 1, gap: 2, minWidth: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 20,
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 17,
    lineHeight: 22,
    color: colorsTurbo['neutral-body'],
  },
  amount: {
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-info'],
    textAlign: 'right',
  },
  sent: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colorsTurbo['red-default'],
  },
  received: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colorsTurbo['green-default'],
  },
  route: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  chain: { width: 14, height: 14, borderRadius: 4, borderCurve: 'continuous' },
  routeArrow: {
    color: colorsTurbo['neutral-secondary'],
    fontSize: 14,
    lineHeight: 18,
  },
  divider: { color: colorsTurbo['neutral-secondary'], fontSize: 12 },
  aggregator: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    fontSize: 12,
    lineHeight: 16,
    color: colorsTurbo['neutral-secondary'],
    maxWidth: 65,
  },
  refund: {
    position: 'absolute',
    top: 0,
    right: 0,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-line'],
  },
  refundText: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    fontSize: 10,
    lineHeight: 14,
    color: colorsTurbo['neutral-title-1'],
  },
}));

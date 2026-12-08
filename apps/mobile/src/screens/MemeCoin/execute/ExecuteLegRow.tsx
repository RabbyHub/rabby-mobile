import React, { useCallback, useEffect } from 'react';
import { type TextStyle, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import RcIconArrowCC from '@/assets2024/memecoin/arrow-cc.svg';
import RcIconStatusExecuting from '@/assets2024/memecoin/status-executing.svg';
import RcIconStatusFailed from '@/assets2024/memecoin/status-failed.svg';
import RcIconStatusPending from '@/assets2024/memecoin/status-pending.svg';
import RcIconStatusSuccess from '@/assets2024/memecoin/status-success.svg';
import { AssetAvatar } from '@/components/AssetAvatar';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { ellipsisAddress } from '@/utils/address';
import { formatUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { DashedDivider } from '../components/DashedDivider';
import { FAIL_REASON_I18N_KEY } from '../engine/constants';
import { getLegDisplayStatuses, isLegRetryable } from '../engine/displayStatus';
import { tokenKey } from '../engine/keys';
import type {
  DisplayStatus,
  ExecLeg,
  FailReason,
  TokenRef,
} from '../engine/types';
import type { MemeTradeTaskStore } from '../hooks/useMemeTradeTask';

// Long amounts shrink to stay whole; names use an ellipsis instead.
const AMOUNT_MIN_FONT_SCALE = 0.5;

const SpinningIcon = () => {
  const rotation = useSharedValue(0);
  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 1000, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(rotation);
  }, [rotation]);
  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
  return (
    <Animated.View style={spinStyle}>
      <RcIconStatusExecuting width={18} height={18} />
    </Animated.View>
  );
};

const LegStatus = ({
  status,
  failReason,
}: {
  status: DisplayStatus;
  failReason?: FailReason;
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });

  if (status === 'hidden') {
    return null;
  }

  let icon: React.ReactNode;
  let text: string;
  let colorStyle: TextStyle;
  if (status === 'pending' || status === 'pendingPrevious') {
    icon = <RcIconStatusPending width={18} height={18} />;
    text =
      status === 'pending'
        ? t('page.memeCoin.execute.statusPending')
        : t('page.memeCoin.execute.statusPendingPrevious');
    colorStyle = styles.colorMuted;
  } else if (status === 'executing') {
    icon = <SpinningIcon />;
    text = t('page.memeCoin.execute.statusExecuting');
    colorStyle = styles.colorExecuting;
  } else if (status === 'success') {
    icon = <RcIconStatusSuccess width={18} height={18} />;
    text = t('page.memeCoin.execute.statusSuccessful');
    colorStyle = styles.colorSuccess;
  } else {
    icon = <RcIconStatusFailed width={18} height={18} />;
    text = t(FAIL_REASON_I18N_KEY[failReason ?? 'failed']);
    colorStyle = styles.colorFailed;
  }

  return (
    <View style={styles.statusRow}>
      {icon}
      <Text style={[styles.statusText, colorStyle]} numberOfLines={2}>
        {text}
      </Text>
    </View>
  );
};

const MemeInfo = ({ meme }: { meme: TokenRef }) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <View style={styles.memeInfo}>
      <Text style={styles.symbol} numberOfLines={1}>
        {meme.symbol}
      </Text>
      <Text style={styles.address} numberOfLines={1}>
        {ellipsisAddress(meme.id, 4)}
      </Text>
    </View>
  );
};

export const ExecuteLegRow = React.memo(function ExecuteLegRow({
  leg,
  legs,
  mode,
  store,
  tokenLogos,
  onRetry,
}: {
  leg: ExecLeg;
  legs: ExecLeg[];
  mode: 'buy' | 'sell';
  store: MemeTradeTaskStore;
  tokenLogos: Record<string, string>;
  onRetry: (key: string) => void;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  // Primitive selectors: a row re-renders only when its own status changes.
  const status = store(s => getLegDisplayStatuses(legs, s.states)[leg.key]);
  const failReason = store(s => s.states[leg.key]?.failReason);
  const retryable = store(s => isLegRetryable(s.states[leg.key]));
  const handlePress = useCallback(() => onRetry(leg.key), [onRetry, leg.key]);
  const payLogo = tokenLogos[tokenKey(leg.pay)];
  const receiveLogo = tokenLogos[tokenKey(leg.receive)];

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={!retryable}
      onPress={handlePress}
      style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.side}>
          <AssetAvatar
            logo={payLogo}
            chain={leg.pay.chain}
            size={40}
            chainSize={16}
          />
          {mode === 'buy' ? (
            <Text
              style={styles.amount}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={AMOUNT_MIN_FONT_SCALE}>
              {formatUsdValue(leg.amountUsd)}
            </Text>
          ) : (
            <MemeInfo meme={leg.pay} />
          )}
        </View>
        <RcIconArrowCC
          width={20}
          height={20}
          color={colorsTurbo['neutral-secondary']}
        />
        <View style={[styles.side, styles.sideEnd]}>
          <AssetAvatar
            logo={receiveLogo}
            chain={leg.receive.chain}
            size={40}
            chainSize={16}
          />
          {mode === 'buy' ? (
            <MemeInfo meme={leg.receive} />
          ) : (
            <Text
              style={styles.symbol}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={AMOUNT_MIN_FONT_SCALE}>
              {`≈${formatUsdValue(leg.amountUsd)}`}
            </Text>
          )}
        </View>
      </View>
      <DashedDivider style={styles.divider} />
      <LegStatus status={status} failReason={failReason} />
    </TouchableOpacity>
  );
});

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  card: {
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-card-1'],
  },
  topRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  side: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sideEnd: {
    justifyContent: 'flex-end',
  },
  memeInfo: {
    flexShrink: 1,
    minWidth: 0,
    gap: 2,
  },
  amount: {
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  symbol: {
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  address: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
  },
  divider: {
    marginTop: 10,
    marginBottom: 10,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusText: {
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
  colorMuted: {
    color: colorsTurbo['neutral-secondary'],
  },
  colorExecuting: {
    color: colorsTurbo['blue-default'],
  },
  colorSuccess: {
    color: colorsTurbo['green-default'],
  },
  colorFailed: {
    color: colorsTurbo['red-default'],
  },
}));

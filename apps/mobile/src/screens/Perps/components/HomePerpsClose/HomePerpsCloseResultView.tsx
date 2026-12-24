import RcIconCloseCC from '@/assets2024/icons/common/close-cc.svg';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
} from '@/constant/layout';
import { IS_ANDROID } from '@/core/native/utils';
import type { Account } from '@/core/startupServices/preference';
import { useTheme2024 } from '@/hooks/theme';
import { SIMPLE_ACCOUNT_COLORS } from '@/screens/PerpsMarketDetail/components/account/visual';
import { ellipsisAddress } from '@/utils/address';
import { formatUsdValue } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

import { CoinAvatar } from '../PerpsMultiAssetPosition/CoinAvatar';
import type { HomePerpsCloseResult } from './closeResult';

/** What the result says about the closed position, as it was when closed. */
export type HomePerpsClosedPosition = HomePerpsCloseResult &
  Readonly<{
    coinName: string;
    isLong: boolean;
    leverage: number;
    logoUrl: string;
  }>;

// The sheet's layout below its handle, top to bottom.
const TOP_PADDING = 12;
const TITLE_HEIGHT = 26;
const SUBTITLE_HEIGHT = 8 + 20;
const HERO_LABEL_HEIGHT = 18 + 2;
const HERO_PERCENT_HEIGHT = 2 + 20;
const ROW_HEIGHT = 40;
const ROWS_HEIGHT = 6 + ROW_HEIGHT * 2 + 6;
const DONE_TOP = 18;
const AGAIN_HEIGHT = 4 + 44;
// The text button under Done keeps the rest of the usual bottom offset.
const BOTTOM_PADDING = 22;
/** A full close that made this much of its margin gets the large amount. */
const BIG_WIN_PERCENT = 5;

const HERO = {
  bigWin: { top: 34, amount: 58, bottom: 26 },
  win: { top: 20, amount: 46, bottom: 20 },
  loss: { top: 20, amount: 46, bottom: 22 },
} as const;

const getHeroKind = (closed: HomePerpsCloseResult): keyof typeof HERO => {
  if (closed.pnl < 0) {
    return 'loss';
  }
  return !closed.isPartial && (closed.pnlPercent ?? 0) >= BIG_WIN_PERCENT
    ? 'bigWin'
    : 'win';
};

/** Under the amount of a profit only; a loss has it beside its PnL row. */
const showsHeroPercent = (closed: HomePerpsCloseResult) =>
  closed.pnl >= 0 && closed.pnlPercent !== null;

const getBottomPadding = (safeAreaBottom: number) =>
  BOTTOM_PADDING + (IS_ANDROID ? safeAreaBottom : 0);

export const getHomePerpsCloseResultHeight = (
  closed: HomePerpsCloseResult,
  safeAreaBottom: number,
) => {
  const hero = HERO[getHeroKind(closed)];
  return (
    TOP_PADDING +
    TITLE_HEIGHT +
    SUBTITLE_HEIGHT +
    hero.top +
    HERO_LABEL_HEIGHT +
    hero.amount +
    (showsHeroPercent(closed) ? HERO_PERCENT_HEIGHT : 0) +
    hero.bottom +
    ROWS_HEIGHT +
    DONE_TOP +
    BOTTOM_BUTTON_SINGLE_HEIGHT +
    AGAIN_HEIGHT +
    getBottomPadding(safeAreaBottom)
  );
};

const formatSignedUsd = (value: number) =>
  `${value >= 0 ? '+' : '-'}${formatUsdValue(Math.abs(value))}`;

const formatSignedPercent = (value: number) =>
  `${value >= 0 ? '+' : '-'}${Math.abs(value).toFixed(2)}%`;

/** The position's PnL leads a profit; what came back leads a loss. */
export const HomePerpsCloseResultView: React.FC<{
  account: Account;
  closed: HomePerpsClosedPosition;
  onClose: () => void;
  onTradeAgain: () => void;
}> = ({ account, closed, onClose, onTradeAgain }) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const kind = getHeroKind(closed);
  const isLoss = kind === 'loss';
  const pnl = formatSignedUsd(closed.pnl);
  const percent =
    closed.pnlPercent === null ? null : formatSignedPercent(closed.pnlPercent);
  const returned = formatUsdValue(closed.returned);
  const realizedPnlLabel = t('page.perps.assetPage.realizedPnl');

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {closed.isPartial
          ? t('page.perps.assetPage.positionPartiallyClosed')
          : t('page.perps.assetPage.positionClosed')}
      </Text>
      <View style={styles.subtitle}>
        <CoinAvatar logo={closed.logoUrl} size={18} />
        <Text style={styles.subtitleText} numberOfLines={1}>
          <Text style={styles.coin}>{closed.coinName}</Text>
          {` · ${closed.isLong ? 'Long' : 'Short'} ${closed.leverage}x`}
        </Text>
      </View>

      <View
        style={[
          styles.hero,
          kind === 'bigWin' && styles.heroBigWin,
          isLoss && styles.heroLoss,
        ]}>
        <Text style={styles.heroLabel}>
          {isLoss
            ? t('page.perps.assetPage.returnedToYourBalance')
            : realizedPnlLabel}
        </Text>
        <Text
          style={[
            styles.amount,
            kind === 'bigWin' && styles.amountBig,
            !isLoss && styles.green,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit>
          {isLoss ? returned : pnl}
        </Text>
        {showsHeroPercent(closed) ? (
          <Text style={styles.percent}>{percent}</Text>
        ) : null}
      </View>

      <View style={styles.rows}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>
            {isLoss
              ? realizedPnlLabel
              : t('page.perps.assetPage.returnedToBalance')}
          </Text>
          <Text style={styles.rowValue} numberOfLines={1}>
            {isLoss ? (percent ? `${pnl} (${percent})` : pnl) : returned}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>
            {t('page.perps.assetPage.account')}
          </Text>
          <View style={styles.account}>
            <WalletIcon
              width={16}
              height={16}
              type={account.brandName}
              address={account.address}
            />
            <Text style={styles.rowValue} numberOfLines={1}>
              {account.aliasName || ellipsisAddress(account.address)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.done}>
        <Button
          type="hyperliquid"
          title={t('global.Done')}
          height={BOTTOM_BUTTON_SINGLE_HEIGHT}
          titleStyle={styles.doneTitle}
          buttonStyle={styles.doneButton}
          onPress={onClose}
        />
      </View>
      <TouchableOpacity
        style={styles.again}
        accessibilityRole="button"
        onPress={onTradeAgain}>
        <Text style={styles.againText}>
          {t('page.perps.assetPage.tradeAgain')}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.closeButton}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t('page.perps.assetPage.close')}
        onPress={onClose}>
        <RcIconCloseCC
          width={20}
          height={20}
          color={colors2024['neutral-foot']}
        />
      </TouchableOpacity>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024, safeAreaInsets }) => {
  const medium14 = {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
  } as const;
  return {
    container: {
      flex: 1,
      paddingTop: TOP_PADDING,
      paddingHorizontal: 20,
      paddingBottom: getBottomPadding(safeAreaInsets.bottom),
    },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: TITLE_HEIGHT,
      fontWeight: '900',
      color: colors2024['neutral-title-1'],
      textAlign: 'center',
    },
    subtitle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 20,
      marginTop: 8,
    },
    subtitleText: {
      ...medium14,
      flexShrink: 1,
      color: colors2024['neutral-foot'],
    },
    coin: {
      fontFamily: 'SF Pro Rounded',
      fontWeight: '800',
      color: colors2024['neutral-title-1'],
    },

    hero: {
      alignItems: 'center',
      paddingTop: HERO.win.top,
      paddingBottom: HERO.win.bottom,
    },
    heroBigWin: {
      paddingTop: HERO.bigWin.top,
      paddingBottom: HERO.bigWin.bottom,
    },
    heroLoss: { paddingTop: HERO.loss.top, paddingBottom: HERO.loss.bottom },
    heroLabel: {
      ...medium14,
      marginBottom: 2,
      color: colors2024['neutral-foot'],
    },
    amount: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 40,
      lineHeight: HERO.win.amount,
      fontWeight: '800',
      letterSpacing: -0.5,
      fontVariant: ['tabular-nums'],
      color: colors2024['neutral-title-1'],
    },
    amountBig: { fontSize: 50, lineHeight: HERO.bigWin.amount },
    green: { color: colors2024['green-default'] },
    percent: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      marginTop: 2,
      color: colors2024['green-default'],
    },

    rows: {
      paddingVertical: 6,
      paddingHorizontal: 16,
      borderRadius: 14,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-bg-2'],
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      height: ROW_HEIGHT,
    },
    rowLabel: { ...medium14, color: colors2024['neutral-foot'] },
    rowValue: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
      textAlign: 'right',
      color: colors2024['neutral-title-1'],
    },
    // The same avatar and spacing as the account row of the form before it.
    account: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      flexShrink: 1,
    },

    done: { marginTop: DONE_TOP },
    doneButton: { backgroundColor: SIMPLE_ACCOUNT_COLORS.accent },
    doneTitle: {
      ...BOTTOM_BUTTON_TITLE_STYLE,
      fontFamily: 'SF Pro Rounded',
      color: SIMPLE_ACCOUNT_COLORS.buttonText,
    },
    again: {
      height: 44,
      marginTop: 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    againText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: colors2024['neutral-body'],
    },
    closeButton: { position: 'absolute', top: 6, right: 24 },
  };
});

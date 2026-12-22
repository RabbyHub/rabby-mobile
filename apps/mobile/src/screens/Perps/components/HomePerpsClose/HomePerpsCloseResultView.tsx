import successAnimation from '@/assets2024/animations/animation-create-success.min.json';
import RcIconCloseCC from '@/assets2024/icons/common/close-cc.svg';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import type { Account } from '@/core/startupServices/preference';
import { usePerpsAccount } from '@/hooks/perps/usePerpsAccount';
import { useTheme2024 } from '@/hooks/theme';
import { SIMPLE_ACCOUNT_COLORS } from '@/screens/PerpsMarketDetail/components/account/visual';
import { ellipsisAddress } from '@/utils/address';
import { formatUsdValue } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import Lottie from 'lottie-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import { CoinAvatar } from '../PerpsMultiAssetPosition/CoinAvatar';
import type { HomePerpsCloseResult } from './closeResult';

/** What the result says about the closed position, as it was when closed. */
export type HomePerpsClosedPosition = HomePerpsCloseResult &
  Readonly<{
    coinName: string;
    isCross: boolean;
    isLong: boolean;
    leverage: number;
    logoUrl: string;
    quoteAsset: string;
  }>;

const TOP_PADDING = 12;
const TITLE_HEIGHT = 24;
const ANIMATION_SIZE = 96;
// Figma 91170:305308, title to the bottom of the account card.
const PROFIT_BODY_HEIGHT = 14 + 74 + 56 + 70;
// Figma 91170:303701, title to the gap above the button.
const LOSS_BODY_HEIGHT = 30 + 118 + 22;

const hasAnimation = (closed: HomePerpsCloseResult) => closed.pnl > 0;

export const getHomePerpsCloseResultHeight = (
  closed: HomePerpsCloseResult,
  safeAreaBottom: number,
) =>
  TOP_PADDING +
  (hasAnimation(closed) ? ANIMATION_SIZE : 0) +
  TITLE_HEIGHT +
  (closed.pnl >= 0 ? PROFIT_BODY_HEIGHT : LOSS_BODY_HEIGHT) +
  BOTTOM_BUTTON_TOP_OFFSET +
  BOTTOM_BUTTON_SINGLE_HEIGHT +
  getBottomButtonBottomOffset(safeAreaBottom);

const formatSignedUsd = (value: number) =>
  `${value >= 0 ? '+' : '-'}${formatUsdValue(Math.abs(value))}`;

const ProfitBody: React.FC<{
  account: Account;
  closed: HomePerpsClosedPosition;
}> = ({ account, closed }) => {
  const { styles } = useTheme2024({ getStyle });
  // The position's account is the current Perps account once it was closed.
  const { accountValue, isAvailableBalanceReady } = usePerpsAccount();

  return (
    <>
      <Text style={styles.profitAmount} numberOfLines={1} adjustsFontSizeToFit>
        {formatSignedUsd(closed.pnl)}
      </Text>
      <View style={styles.profitDetail}>
        <CoinAvatar logo={closed.logoUrl} size={20} />
        <Text style={styles.profitCoin}>
          {closed.coinName}
          <Text style={styles.profitSecondary}>{`/${closed.quoteAsset}`}</Text>
        </Text>
        <Text style={styles.profitDot}>•</Text>
        <Text style={styles.profitSecondary}>
          {formatUsdValue(closed.value)}
        </Text>
        {closed.pnlPercent === null ? null : (
          <Text style={styles.profitPercent}>
            {`(+${closed.pnlPercent.toFixed(2)}%)`}
          </Text>
        )}
      </View>
      <View style={styles.accountCard}>
        <WalletIcon
          width={46}
          height={46}
          borderRadius={12}
          type={account.brandName}
          address={account.address}
        />
        <View style={styles.accountText}>
          <Text style={styles.accountName} numberOfLines={1}>
            {account.aliasName || ellipsisAddress(account.address)}
          </Text>
          <Text style={styles.accountValue}>
            {isAvailableBalanceReady ? formatUsdValue(accountValue) : '-'}
          </Text>
        </View>
      </View>
    </>
  );
};

const LossBody: React.FC<{
  account: Account;
  closed: HomePerpsClosedPosition;
}> = ({ account, closed }) => {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <LinearGradient
      colors={
        isLight
          ? ['rgba(255, 255, 255, 0.9)', 'rgba(255, 255, 255, 0.54)']
          : [colors2024['neutral-bg-2'], colors2024['neutral-bg-2']]
      }
      start={{ x: 0, y: 1 }}
      end={{ x: 1, y: 0 }}
      style={styles.positionCard}>
      <View style={styles.positionMain}>
        <View style={styles.positionLeft}>
          <View style={styles.positionCoinRow}>
            <CoinAvatar logo={closed.logoUrl} size={28} />
            <Text style={styles.positionCoin} numberOfLines={1}>
              {closed.coinName}
              <Text style={styles.positionQuote}>
                {`/${closed.quoteAsset}`}
              </Text>
            </Text>
          </View>
          <View style={styles.tagRow}>
            <View
              style={[
                styles.tag,
                closed.isLong ? styles.longTag : styles.shortTag,
              ]}>
              <Text
                style={[
                  styles.tagText,
                  closed.isLong ? styles.longText : styles.shortText,
                ]}>
                {closed.isLong ? 'Long' : 'Short'} {closed.leverage}x
              </Text>
            </View>
            <View style={styles.tag}>
              <Text style={styles.tagText}>
                {closed.isCross
                  ? t('page.perpsDetail.PerpsPosition.cross')
                  : t('page.perpsDetail.PerpsPosition.isolated')}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.positionRight}>
          <Text style={styles.positionValue}>
            {formatUsdValue(closed.value)}
          </Text>
          <Text style={styles.positionPnl}>{formatSignedUsd(closed.pnl)}</Text>
        </View>
      </View>
      <View style={styles.positionAccount}>
        <WalletIcon
          width={14}
          height={14}
          type={account.brandName}
          address={account.address}
        />
        <Text style={styles.positionAccountName} numberOfLines={1}>
          {account.aliasName || ellipsisAddress(account.address)}
        </Text>
      </View>
    </LinearGradient>
  );
};

/** Figma 91170:305308 (profit) and 91170:303701 (loss). */
export const HomePerpsCloseResultView: React.FC<{
  account: Account;
  closed: HomePerpsClosedPosition;
  onClose: () => void;
  onViewInPerps: () => void;
}> = ({ account, closed, onClose, onViewInPerps }) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <View style={styles.body}>
        {hasAnimation(closed) ? (
          <Lottie
            source={successAnimation}
            style={styles.animation}
            loop={false}
            autoPlay
          />
        ) : null}
        <Text style={styles.title}>
          {closed.isPartial
            ? t('page.perps.assetPage.positionPartiallyClosed')
            : t('page.perps.assetPage.positionClosed')}
        </Text>
        {closed.pnl >= 0 ? (
          <ProfitBody account={account} closed={closed} />
        ) : (
          <LossBody account={account} closed={closed} />
        )}
      </View>
      <TouchableOpacity
        style={styles.closeButton}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('page.perps.assetPage.close')}
        onPress={onClose}>
        <RcIconCloseCC
          width={20}
          height={20}
          color={colors2024['neutral-secondary']}
        />
      </TouchableOpacity>
      <View style={styles.footer}>
        <Button
          type="hyperliquid"
          title={t('page.perps.assetPage.viewInPerps')}
          height={BOTTOM_BUTTON_SINGLE_HEIGHT}
          titleStyle={styles.buttonTitle}
          buttonStyle={styles.button}
          onPress={onViewInPerps}
        />
      </View>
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
    container: { flex: 1 },
    body: {
      flex: 1,
      alignItems: 'center',
      paddingTop: TOP_PADDING,
      paddingHorizontal: 20,
    },
    animation: { width: ANIMATION_SIZE, height: ANIMATION_SIZE },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: TITLE_HEIGHT,
      fontWeight: '800',
      color: colors2024['neutral-title-1'],
      textAlign: 'center',
    },
    closeButton: { position: 'absolute', top: 14, right: 20 },
    footer: {
      paddingHorizontal: 20,
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
    },
    button: { backgroundColor: SIMPLE_ACCOUNT_COLORS.accent },
    buttonTitle: {
      ...BOTTOM_BUTTON_TITLE_STYLE,
      fontFamily: 'SF Pro Rounded',
      color: SIMPLE_ACCOUNT_COLORS.buttonText,
    },

    profitAmount: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 36,
      lineHeight: 42,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
      color: colors2024['green-default'],
      marginTop: 14,
    },
    profitDetail: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 20,
      gap: 6,
      marginTop: 12,
    },
    profitCoin: { ...medium14, color: colors2024['neutral-title-1'] },
    profitSecondary: { ...medium14, color: colors2024['neutral-secondary'] },
    profitDot: { ...medium14, color: colors2024['neutral-info'] },
    profitPercent: { ...medium14, color: colors2024['green-default'] },
    accountCard: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 70,
      marginTop: 56,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-bg-0'],
    },
    accountText: { flex: 1, gap: 4 },
    accountName: { ...medium14, color: colors2024['neutral-secondary'] },
    accountValue: {
      ...medium14,
      fontWeight: '700',
      color: colors2024['neutral-body'],
    },

    positionCard: {
      alignSelf: 'stretch',
      height: 118,
      marginTop: 30,
      paddingVertical: 13,
      borderWidth: 1,
      borderColor: colors2024['neutral-bg-1'],
      borderRadius: 14,
      borderCurve: 'continuous',
      overflow: 'hidden',
    },
    positionMain: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
    },
    positionLeft: { flex: 1, gap: 8 },
    positionCoinRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    positionCoin: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      flexShrink: 1,
      color: colors2024['neutral-title-1'],
    },
    positionQuote: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: colors2024['neutral-info'],
    },
    tagRow: { flexDirection: 'row', gap: 4 },
    tag: {
      height: 18,
      justifyContent: 'center',
      paddingHorizontal: 4,
      borderRadius: 4,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-bg-5'],
    },
    longTag: { backgroundColor: colors2024['green-light-1'] },
    shortTag: { backgroundColor: colors2024['red-light-1'] },
    tagText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      color: colors2024['neutral-foot'],
    },
    longText: { color: colors2024['green-default'] },
    shortText: { color: colors2024['red-default'] },
    positionRight: { alignItems: 'flex-end', gap: 5 },
    positionValue: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '500',
      color: colors2024['neutral-title-1'],
    },
    positionPnl: { ...medium14, color: colors2024['red-default'] },
    positionAccount: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 10,
      paddingTop: 10,
      paddingHorizontal: 12,
      borderTopWidth: 0.5,
      borderTopColor: colors2024['neutral-bg-5'],
    },
    positionAccountName: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '400',
      flexShrink: 1,
      color: colors2024['neutral-secondary'],
    },
  };
});

import React, { useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Image,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { TokenDetailWithPriceCurve } from '@rabby-wallet/rabby-api/dist/types';
import { AssetAvatar } from '@/components/AssetAvatar';
import { Tip } from '@/components/Tip';
import { useThemeTurbo } from '@/hooks/theme';
import { watchlistRealtimePriceAtom } from '../atom';
import { createGetStylesTurbo } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';
import { ellipsisOverflowedText } from '@/utils/text';
import { formatUsdValueKMB } from '../../Home/utils/price';
import { formatPrice } from '@/utils/number';
import LinearGradient from 'react-native-linear-gradient';
import { Skeleton } from '@rneui/themed';
import { isLpToken } from '@/utils/lpToken';
import LpTokenIcon from '@/screens/Home/components/LpTokenIcon';
import { Text } from '@/components/Typography';
import { formatPercentageKMB } from '@/utils/formatPercentageKMB';
import { isNumber } from 'lodash';
import { useAtomValue } from 'jotai';
import { selectAtom } from 'jotai/utils';
import { NoOpen } from './NoOpen';
import RcIconWarningCircleCC from '@/assets2024/icons/common/WarningFill-cc.svg';
import { useTranslation } from 'react-i18next';

const PercentChangeBadge = ({
  percent,
  isClosed = false,
}: {
  percent?: number;
  isClosed?: boolean;
}) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const isZeroChange = useMemo(() => {
    return percent === 0;
  }, [percent]);
  const isPositive = useMemo(() => {
    return (percent || 0) > 0;
  }, [percent]);
  const percentStr = useMemo(() => {
    return formatPercentageKMB(Number(percent) || 0);
  }, [percent]);
  return (
    <View style={styles.trendWrapper}>
      <View
        style={[
          styles.trendContainer,
          {
            backgroundColor: isClosed
              ? colorsTurbo['neutral-bg-5']
              : isZeroChange
              ? colorsTurbo['neutral-bg-5']
              : isPositive
              ? colorsTurbo['green-default']
              : colorsTurbo['red-default'],
          },
        ]}>
        <Text
          style={StyleSheet.flatten([
            styles.changeText,
            {
              fontSize: getPercentSize(percentStr),
              color: isClosed
                ? colorsTurbo['neutral-secondary']
                : isZeroChange
                ? colorsTurbo['neutral-secondary']
                : colorsTurbo['neutral-InvertHighlight'],
            },
          ])}>
          {percentStr}
        </Text>
        {isClosed ? (
          <Tip
            content={t('page.market.marketNotOpenTooltip')}
            arrowSize={{ width: 10, height: 4 }}>
            <RcIconWarningCircleCC
              width={12}
              height={12}
              color={colorsTurbo['neutral-info']}
            />
          </Tip>
        ) : null}
      </View>
    </View>
  );
};
const getPercentSize = (per: string) => {
  if (per.length > 4) {
    return 13;
  }
  return 14;
};
interface TokenListItemProps {
  item: TokenDetailWithPriceCurve;
  onPress: (item: TokenDetailWithPriceCurve) => void;
  style?: StyleProp<ViewStyle>;
}

const TokenListItemComponent = ({
  item,
  onPress,
  style,
}: TokenListItemProps) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const uuid = `${item.chain}:${item.id}`;
  const realtimePrice = useAtomValue(
    React.useMemo(
      () => selectAtom(watchlistRealtimePriceAtom, state => state[uuid]),
      [uuid],
    ),
  );
  const displayPrice = realtimePrice?.price ?? item.price;
  const displayPriceChange =
    realtimePrice?.price_24h_change ?? item.price_24h_change;

  const hideSubLine = useMemo(() => {
    return !item.asset && !item.identity?.fdv;
  }, [item.asset, item.identity?.fdv]);

  return (
    <TouchableOpacity
      style={[styles.tokenItem, style]}
      onPress={() => onPress(item)}>
      <View style={styles.tokenLeftSection}>
        <View style={styles.tokenInfoContainer}>
          {/* Token Chain Logo */}
          <AssetAvatar
            logo={item.logo_url}
            size={40}
            chain={item.chain}
            chainSize={16}
            innerChainStyle={styles.chainLogo}
          />
          <View style={styles.tokenInfo}>
            {/* symbol */}
            <View style={styles.tokenNameContainer}>
              <Text
                style={styles.tokenName}
                numberOfLines={1}
                ellipsizeMode="tail">
                {ellipsisOverflowedText(getTokenSymbol(item), 12)}
              </Text>
              {item.launchpad?.logo ? (
                <Image
                  source={{ uri: item.launchpad?.logo }}
                  style={styles.fourMemeIcon}
                  width={18}
                  height={18}
                />
              ) : null}
              {isLpToken(item) && (
                <View style={styles.lpTokenIconContainer}>
                  <LpTokenIcon protocolId={item.protocol_id || ''} />
                </View>
              )}
            </View>
            {!hideSubLine && (
              <View style={styles.tokenAssetContainer}>
                {!!item.asset && (
                  <>
                    {item.asset?.logo ? (
                      <Image
                        source={{ uri: item.asset?.logo }}
                        style={styles.fourMemeIcon}
                        width={16}
                        height={16}
                      />
                    ) : null}
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={styles.rwaName}>
                      {item.asset?.name}
                    </Text>
                    <Text style={styles.tokenFdvSeparator}>|</Text>
                  </>
                )}
                {!!item.identity?.fdv && (
                  <Text numberOfLines={1} style={styles.tokenFdv}>
                    {formatUsdValueKMB(item.identity?.fdv ?? 0)}
                  </Text>
                )}
              </View>
            )}
            {/* Chain Logo */}
          </View>
        </View>
      </View>
      <View style={styles.tokenRightSection}>
        {/* 价格 */}
        <Text style={styles.priceText}>${formatPrice(displayPrice)}</Text>
        {/* 24小时价格百分比,如果市场关闭则显示No Open */}
        {item.market_status === 'closed' ? (
          isNumber(displayPriceChange) ? (
            <PercentChangeBadge percent={displayPriceChange} isClosed />
          ) : (
            <NoOpen />
          )
        ) : (
          isNumber(displayPriceChange) && (
            <PercentChangeBadge percent={displayPriceChange} />
          )
        )}
      </View>
    </TouchableOpacity>
  );
};

export const TokenListItem = React.memo(TokenListItemComponent);

export const TokenItemSkeleton = () => {
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle: getStyles });
  return (
    <LinearGradient
      colors={[colorsTurbo['neutral-bg-5'], 'transparent']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.skeletonContainer}>
      <Skeleton style={styles.skeletonItem} height={74} />
    </LinearGradient>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  tokenItem: {
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 8,
    display: 'flex',
    flexDirection: 'row',
    alignContent: 'center',
  },
  tokenLeftSection: {
    justifyContent: 'center',
    flexDirection: 'column',
    alignItems: 'center',
    flex: 1,
  },
  tokenInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenInfo: {
    flex: 1,
    gap: 4,
    justifyContent: 'center',
    marginLeft: 8,
  },
  tokenNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rwaName: {
    fontSize: 13,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    lineHeight: 18,
    flexShrink: 1,
  },
  tokenFdv: {
    fontSize: 13,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    lineHeight: 18,
  },
  tokenName: {
    fontSize: 16,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    lineHeight: 20,
    flexShrink: 1,
    minWidth: 0,
  },
  chainLogo: {
    borderWidth: 1.5,
    borderColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  tokenRightSection: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 4,
    justifyContent: 'center',
  },
  trendWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  priceText: {
    fontWeight: '500',
    fontSize: 17,
    lineHeight: 22,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  changeText: {
    fontWeight: '700',
    fontSize: 14,
    lineHeight: 18,
    color: colorsTurbo['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
    //width: '100%',
  },
  trendContainer: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'center',
    alignContent: 'center',
    paddingVertical: 6,
    borderRadius: 6,
    borderCurve: 'continuous',
    width: 78,
    gap: 2,
    alignItems: 'center',
  },
  skeletonContainer: {
    width: '100%',
    height: 74,
    padding: 0,
    borderRadius: 16,
    borderCurve: 'continuous',
    marginTop: 8,
  },
  skeletonItem: {
    backgroundColor: 'transparent',
  },
  lpTokenIconContainer: {
    marginLeft: 0,
    flexShrink: 0,
    justifyContent: 'flex-start',
    width: 16,
  },
  tokenAssetContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  tokenFdvSeparator: {
    fontSize: 13,
    fontWeight: '500',
    color: colorsTurbo['neutral-line'],
    fontFamily: 'SF Pro Rounded',
    lineHeight: 18,
  },
  fourMemeIcon: {
    width: 18,
    height: 18,
    flexShrink: 0,
  },
}));

import { NFTItem, TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { StyleProp, StyleSheet, TextStyle, View } from 'react-native';
import { formatAssetUsdValue, formatTokenAmount } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import { getTokenSymbol } from '@/utils/token';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ellipsisOverflowedText } from '@/utils/text';
import type { TokenChangeDataItem } from '@/types/history';
import { Text } from '@/components/Typography';

const TxChangeItem = ({
  item,
  isSend,
  amount,
  needShowEllips,
}: {
  item?: TokenItem | NFTItem;
  isSend?: boolean;
  amount: number;
  needShowEllips?: boolean;
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  // const tokenId = item?.id;
  const isNft = item?.id?.length === 32;
  const { t } = useTranslation();
  const isMemo = useMemo(() => {
    if (isNft) {
      return !(item as NFTItem).collection?.is_core;
    }
    return !item?.is_core;
  }, [item, isNft]);

  const tokenChangeStyle = StyleSheet.flatten([
    styles.text,
    isSend ? styles.textNegative : null,
    isMemo ? styles.memoText : null,
  ]) as StyleProp<TextStyle>;

  return (
    <View style={styles.item}>
      <Text
        style={[tokenChangeStyle, styles.tokenChangeDelta]}
        numberOfLines={1}
        ellipsizeMode="tail">
        {isSend ? '-' : '+'}
        {isNft ? amount : formatTokenAmount(amount)}{' '}
        {isNft
          ? t('page.singleHome.sectionHeader.Nft')
          : ellipsisOverflowedText(getTokenSymbol(item as TokenItem), 5)}
        {needShowEllips && getTokenSymbol(item as TokenItem).length <= 5
          ? '...'
          : ''}
      </Text>
    </View>
  );
};

export const TxChange = ({
  style,
  tokenChangeData,
}: {
  tokenChangeData: TokenChangeDataItem[];
} & RNViewProps) => {
  const { styles } = useThemeTurbo({ getStyle });

  const filterReceives = useMemo(() => {
    return (tokenChangeData || []).filter(item => item.type === 'receive');
  }, [tokenChangeData]);

  const filterSends = useMemo(() => {
    return (tokenChangeData || []).filter(item => item.type === 'send');
  }, [tokenChangeData]);

  const calcUsdValue = useCallback((item: TokenChangeDataItem) => {
    const { amount, price: _price, token_id } = item;
    const isNft = token_id?.length === 32;
    if (isNft) {
      return '';
    }

    const price = _price ?? (item.token as TokenItem)?.price;

    if (price) {
      return formatAssetUsdValue(amount * price);
    }
    return '';
  }, []);

  return (
    <View style={[styles.container, style]}>
      <>
        {filterReceives.length > 0 && (
          <>
            <View style={styles.rowBox}>
              <TxChangeItem
                key={filterReceives[0].token_id}
                item={filterReceives[0].token}
                amount={filterReceives[0].amount}
                needShowEllips={filterReceives.length > 1}
              />
            </View>
            {filterSends.length === 0 && (
              <Text style={styles.usdText}>
                {calcUsdValue(filterReceives[0])}
              </Text>
            )}
          </>
        )}
        {filterSends.length > 0 && (
          <>
            <View style={styles.rowBox}>
              <TxChangeItem
                isSend={true}
                key={filterSends[0].token_id}
                item={filterSends[0].token}
                amount={filterSends[0].amount}
                needShowEllips={filterSends.length > 1}
              />
            </View>
            {filterReceives.length === 0 && (
              <Text style={styles.usdText}>{calcUsdValue(filterSends[0])}</Text>
            )}
          </>
        )}
      </>
    </View>
  );
};

const ChangeSizes = {
  gap: 2,
};
const getStyle = createGetStylesTurbo(({ colors, colorsTurbo }) => ({
  container: {
    flexDirection: 'column',
    gap: 3,
    minWidth: 0,
    flexShrink: 1,
    // height: 40,
  },
  rowBox: {
    justifyContent: 'flex-end',
    gap: ChangeSizes.gap,
    flexDirection: 'row',
  },
  item: {
    flexShrink: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: ChangeSizes.gap,
  },
  media: {
    width: 14,
    height: 14,
    borderRadius: 2,
    borderCurve: 'continuous',
  },
  text: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['green-default'],
    minWidth: 0,
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: 'SF Pro Rounded',
  },
  usdText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'right',
    fontFamily: 'SF Pro Rounded',
  },
  tokenChangeDelta: {
    justifyContent: 'flex-end',
  },
  textNegative: {
    color: colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  memoText: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
  },
  tokenLabel: {
    position: 'relative',
    top: 0,
  },
}));

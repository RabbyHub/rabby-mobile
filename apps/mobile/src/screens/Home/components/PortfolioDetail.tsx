import React, { useMemo } from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import { colord } from 'colord';
import LinearGradient from 'react-native-linear-gradient';
import groupBy from 'lodash/groupBy';
import { RcIconInfoCC } from '@/assets/icons/common';
import { AssetAvatar, Tip } from '@/components';
import { useThemeTurbo } from '@/hooks/theme';
import { formatAssetNetworth } from '@/utils/math';
import { getTokenSymbol } from '@/utils/token';
import {
  PortfolioItemToken,
  PortfolioItemNft,
  NftCollection,
} from '@rabby-wallet/rabby-api/dist/types';
import { formatAmount, formatAssetUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { IProtocolPortfolio } from '@/store/protocols';
import { Text } from '@/components/Typography';

export const PortfolioHeader = ({
  data,
  name,
}: {
  data: IProtocolPortfolio;
  name: string;
  showDescription?: boolean;
}) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  return (
    <View style={styles.portfolioHeader}>
      <View style={styles.portfolioTypeDesc}>
        <View style={styles.portfolioType}>
          <Text style={styles.portfolioTypeText}>{name}</Text>
        </View>
      </View>
      <View>
        <Text style={styles.portfolioNetWorth}>
          {formatAssetUsdValue(data.netWorth)}
        </Text>
      </View>
    </View>
  );
};

type TokenItem = {
  id: string;
  chain: string;
  _logo: string;
  amount: number;
  _symbol: string;
  _amount: string;
  _netWorth: number;
  _netWorthStr: string;
  isToken?: boolean;
  tip?: string;
};

export const TokenList = ({
  name,
  tokens,
  style,
  nfts,
  fraction,
  headerStyle,
}: {
  name: string;
  tokens?: PortfolioItemToken[];
  style?: ViewStyle;
  nfts?: PortfolioItemNft[];
  fraction?: {
    collection: NftCollection;
    value: number;
    shareToken: PortfolioItemToken;
  };
  headerStyle?: StyleProp<ViewStyle>;
}) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  const headers = useMemo(() => {
    return [name, 'Amount'];
  }, [name]);

  const _tokens: TokenItem[] = useMemo(() => {
    return (tokens ?? [])
      .map(x => {
        const _netWorth = x.amount * x.price || 0;

        return {
          id: x.id,
          chain: x.chain,
          amount: x.amount,
          _logo: x.logo_url,
          _symbol: getTokenSymbol(x),
          _amount: formatAmount(x.amount),
          _netWorth: _netWorth,
          _netWorthStr: formatAssetNetworth(_netWorth),
          isToken: true,
        };
      })
      .sort((m, n) => n._netWorth - m._netWorth);
  }, [tokens]);

  const _nfts: TokenItem[] = useMemo(() => {
    return polyNfts(nfts ?? []).map(n => {
      const floorToken = n.collection?.floor_price_token;
      const _netWorth = floorToken
        ? floorToken.amount * floorToken.price * n.amount
        : 0;
      const _symbol = getCollectionDisplayName(n.collection);

      return {
        id: n.id || '',
        chain: n.collection?.chain_id || '',
        _logo: n.collection?.logo_url || '',
        _symbol,
        amount: n.amount,
        _amount: `${_symbol} x${n.amount}`,
        _netWorth,
        _netWorthStr: _netWorth ? formatAssetNetworth(_netWorth) : '-',
        tip: _netWorth
          ? 'Calculated based on the floor price recognized by this protocol.'
          : '',
      };
    });
  }, [nfts]);

  const _fraction: TokenItem | null = useMemo(() => {
    return fraction
      ? {
          id: `fraction${
            fraction.collection.id + fraction.collection.chain_id
          }`,
          chain: fraction.collection.chain_id,
          _logo: fraction.collection.logo_url,
          _symbol: getCollectionDisplayName(fraction.collection),
          amount: fraction.shareToken.amount,
          _amount: `${formatAmount(
            fraction.shareToken.amount,
          )} ${getTokenSymbol(fraction.shareToken)}`,
          _netWorth: fraction.value,
          _netWorthStr: fraction.value
            ? formatAssetNetworth(fraction.value ?? 0)
            : '-',
          tip: fraction.value
            ? 'Calculate based on the price of the linked ERC20 token.'
            : '',
        }
      : null;
  }, [fraction]);

  const list = useMemo(() => {
    const result = [_fraction, ..._nfts]
      .filter((x): x is TokenItem => !!x)
      .sort((m, n) => {
        return !m._netWorth && !n._netWorth
          ? (n.amount || 0) - (m.amount || 0)
          : (n._netWorth || 0) - (m._netWorth || 0);
      });

    result.push(..._tokens);

    return result;
  }, [_fraction, _nfts, _tokens]);

  return list.length ? (
    <View style={StyleSheet.flatten([styles.tokenList, style])}>
      <View style={[styles.tokenRow, styles.tokenRowHeader, headerStyle]}>
        {headers.map((h, i) => {
          const isLast = i === headers.length - 1;

          return (
            <Text
              key={`${h}-${i}`}
              style={StyleSheet.flatten([
                styles.tokenListHeader,
                isLast && styles.alignRight,
              ])}>
              {h}
            </Text>
          );
        })}
      </View>
      {list.map((l, index) => {
        const isLast = index === list.length - 1;
        return (
          <View key={l.id} style={isLast ? undefined : styles.itemSeparator}>
            <View style={[styles.tokenRow, styles.tokenRowToken]} key={l.id}>
              <View style={[styles.tokenListCol, styles.tokenListSymbol]}>
                <AssetAvatar
                  logo={l._logo}
                  logoStyle={l.isToken ? undefined : styles.nftIcon}
                  size={24}
                />
                <Text style={styles.tokenListSymbolText} numberOfLines={1}>
                  {l._symbol}
                </Text>
              </View>
              <View
                style={StyleSheet.flatten([
                  styles.tokenListCol,
                  styles.flexCenter,
                  styles.flexRight,
                  styles.alignRight,
                ])}>
                <Text style={styles.tokenListColText}>{l._netWorthStr}</Text>
                <Text style={styles.tokenAmountText}>
                  {formatAmount(l.amount)}
                </Text>
                {l.tip ? (
                  <Tip content={l.tip}>
                    <RcIconInfoCC
                      width={12}
                      height={12}
                      style={styles.nftIconInfo}
                    />
                  </Tip>
                ) : null}
              </View>
            </View>
          </View>
        );
      })}
    </View>
  ) : null;
};

type SupplementType = {
  label: string;
  content: React.ReactNode;
};

type SupplementsProps = {
  data?: Array<SupplementType | undefined | false>;
  style?: StyleProp<ViewStyle>;
};

export const Supplements = ({ data, style }: SupplementsProps) => {
  const { styles, colorsTurbo, colors } = useThemeTurbo({
    getStyle: getStyles,
  });

  const list = useMemo(
    () => data?.filter((x): x is SupplementType => !!x),
    [data],
  );

  const linearColors = useMemo(() => {
    return [
      colord(colors['blue-default']).alpha(0.1).toRgbString(),
      colord(colorsTurbo['neutral-title-2']).alpha(0).toRgbString(),
    ];
  }, [colors, colorsTurbo]);

  return list?.length ? (
    <LinearGradient
      colors={linearColors}
      useAngle
      angle={90}
      style={[styles.supplements, style]}>
      {list.map(s => (
        <View style={styles.supplementField} key={s.label}>
          <Text style={styles.fieldLabel}>{s.label}</Text>
          <Text style={styles.fieldContent}>{s.content}</Text>
        </View>
      ))}
    </LinearGradient>
  ) : null;
};

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  portfolioHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    // paddingHorizontal: 8,
    marginBottom: 12,
  },
  portfolioTypeDesc: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  portfolioType: {
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    paddingVertical: 2,
    height: 20,
    backgroundColor: colorsTurbo['neutral-line'],
  },
  portfolioTypeText: {
    fontSize: 12,
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    lineHeight: 16,
  },
  portfolioDesc: {
    marginLeft: 8,
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    maxWidth: 160,
    flexShrink: 1,
  },
  portfolioNetWorth: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'right',
    lineHeight: 18,
  },
  tokenRowChange: {
    fontSize: 10,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'right',
  },

  // tokenlist
  tokenList: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 8,
    borderCurve: 'continuous',
    overflow: 'hidden',
    // marginTop: 12,
    marginBottom: 12,
  },
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    // paddingHorizontal: 8,
  },
  arrowStyle: {
    marginLeft: -4,
  },
  tokenRowToken: {
    // height: 32,
    paddingVertical: 6,
  },
  hightlightRow: {
    backgroundColor: 'rgba(112, 132, 255, 0.04)',
  },
  tokenRowHeader: {
    paddingTop: 8,
    paddingBottom: 6,
  },
  tokenListHeader: {
    // paddingHorizontal: 2,
    flexBasis: '35%',
    flexGrow: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    textTransform: 'capitalize',
  },
  tokenListCol: {
    flexBasis: '35%',
    flexGrow: 1,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-body'],
  },
  tokenAmountText: {
    color: colorsTurbo['neutral-secondary'],
    fontSize: 12,
    fontWeight: 500,
    lineHeight: 16,
  },
  tokenListColText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    lineHeight: 16,
  },
  tokenListSymbol: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  tokenTextHightlight: {
    color: colorsTurbo['brand-default'],
  },
  tokenListSymbolText: {
    paddingLeft: 4,
    paddingRight: 4,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    flexShrink: 1,
  },
  alignRight: {
    flexBasis: '30%',
    textAlign: 'right',
  },
  flexCenter: {
    alignItems: 'flex-end',
    display: 'flex',
    justifyContent: 'center',
    flexDirection: 'column',
  },
  flexRight: {
    justifyContent: 'flex-end',
  },
  // supplements
  supplements: {
    // marginTop: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  supplementField: {
    width: '50%',
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
  },
  fieldLabel: {
    paddingLeft: 10,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-secondary'],
  },
  fieldContent: {
    marginLeft: 8,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['brand-default'],
  },
  nftIcon: {
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  nftIconInfo: {
    marginLeft: 4,
  },
  itemSeparator: {
    // marginBottom: 12,
  },
  button: {
    marginTop: 0,
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['brand-light-1'],
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: colorsTurbo['brand-default'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
}));

export const polyNfts = (nfts: PortfolioItemNft[]) => {
  const poly = groupBy(nfts, n => n.collection.id + n.collection.chain_id);
  return Object.values(poly).map(arr => {
    const amount = arr.reduce((sum, n) => {
      sum += n.amount;
      return sum;
    }, 0);
    return { ...arr[0], amount };
  });
};

export const getCollectionDisplayName = (c?: NftCollection) =>
  c ? c.symbol || c.name : '';

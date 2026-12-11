import React, { memo, useCallback, useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import type { FlatListProps } from 'react-native';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { TokenRowV2 } from '@/screens/Home/components/AssetRenderItems';
import { navigateDeprecated } from '@/utils/navigation';
import { ASSETS_ITEM_HEIGHT_NEW, RootNames } from '@/constant/layout';
import { ITokenItem } from '@/store/tokens';
import { useFindAccountByAddress } from './hooks/share';
import AutoLockView from '@/components/AutoLockView';
import {
  GlobalModalViewProps,
  MODAL_NAMES,
} from '@/components/GlobalBottomSheetModal/types';
import { AssetAvatar } from '@/components/AssetAvatar';
import { Text } from '@/components/Typography';
import { AccountOverview } from '@/screens/Home/components/AccountOverview';
import { getTokenSymbol } from '@/utils/token';
import { formatAmountValueKMB } from '@/screens/TokenDetail/util';
import type { KeyringAccountWithAlias } from '@/hooks/account';

const ROW_MARGIN_BOTTOM = 8;
const LIST_PADDING_TOP = 12;
const ROW_EXTENT = ASSETS_ITEM_HEIGHT_NEW + ROW_MARGIN_BOTTOM;

const getItemLayout: NonNullable<FlatListProps<ITokenItem>['getItemLayout']> = (
  _data,
  index,
) => ({
  length: ROW_EXTENT,
  offset: LIST_PADDING_TOP + ROW_EXTENT * index,
  index,
});

type TokenGroupDetailSheetProps = GlobalModalViewProps<
  MODAL_NAMES.TOKEN_GROUP_DETAIL,
  {
    tokens: ITokenItem[];
    amountOnly?: boolean;
    isCustomTestnetToken?: boolean;
  }
>;

const AmountOnlyTokenDistributionRow = memo(
  ({
    token,
    account,
    onPress,
  }: {
    token: ITokenItem;
    account?: KeyringAccountWithAlias;
    onPress(token: ITokenItem): void;
  }) => {
    const { styles } = useThemeTurbo({ getStyle });
    const handlePress = useCallback(() => onPress(token), [onPress, token]);

    return (
      <TouchableOpacity style={styles.amountOnlyRow} onPress={handlePress}>
        <AssetAvatar
          logo={token.logo_url}
          chain={token.chain}
          size={46}
          chainSize={18}
          innerChainStyle={styles.innerChain}
          style={styles.tokenAvatar}
        />
        <View style={styles.amountOnlyContent}>
          <View style={styles.amountOnlyInfo}>
            <Text numberOfLines={1} style={styles.tokenSymbol}>
              {getTokenSymbol(token)}
            </Text>
            {!!account && (
              <AccountOverview
                account={account}
                logoSize={14}
                textStyle={styles.accountText}
              />
            )}
          </View>
          <Text numberOfLines={1} style={styles.tokenBalance}>
            {formatAmountValueKMB(token.amount, 4, true)}
          </Text>
        </View>
      </TouchableOpacity>
    );
  },
);

const TokenGroupDetailSheet: React.FC<TokenGroupDetailSheetProps> = ({
  tokens,
  amountOnly,
  isCustomTestnetToken,
  onCancel,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const getAccountByAddress = useFindAccountByAddress();
  const sortedTokens = useMemo(() => {
    return tokens.slice().sort((a, b) => {
      if (a.is_core && !b.is_core) {
        return -1;
      }
      if (!a.is_core && b.is_core) {
        return 1;
      }
      const aValue = (a.price ?? 0) * (a.amount ?? 0);
      const bValue = (b.price ?? 0) * (b.amount ?? 0);
      return bValue - aValue;
    });
  }, [tokens]);

  const handleOpenTokenDetail = useCallback(
    (token: ITokenItem) => {
      const account = getAccountByAddress(token.owner_addr);
      onCancel?.();
      navigateDeprecated(RootNames.TokenDetail, {
        token: token,
        unHold: false,
        needUseCacheToken: true,
        account,
        isCustomTestnetToken,
      });
    },
    [getAccountByAddress, isCustomTestnetToken, onCancel],
  );

  return (
    <AutoLockView as="View" style={styles.container}>
      <BottomSheetFlatList
        data={sortedTokens}
        keyExtractor={item =>
          `${item.owner_addr}-${item.chain}-${item.id}-${item.inner_id ?? ''}`
        }
        contentContainerStyle={styles.list}
        getItemLayout={getItemLayout}
        renderItem={({ item }) => {
          const account = getAccountByAddress(item.owner_addr);
          return (
            <View style={styles.rowWrap}>
              {amountOnly ? (
                <AmountOnlyTokenDistributionRow
                  token={item}
                  account={account}
                  onPress={handleOpenTokenDetail}
                />
              ) : (
                <TokenRowV2
                  data={item}
                  onTokenPress={handleOpenTokenDetail}
                  logoSize={46}
                  chainLogoSize={18}
                  style={styles.renderItemWrapper}
                  account={account}
                  scene="portfolio"
                />
              )}
            </View>
          );
        }}
      />
    </AutoLockView>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    flex: 1,
    backgroundColor: colorsTurbo['neutral-bg-0'],
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: LIST_PADDING_TOP,
    paddingBottom: 24,
  },
  rowWrap: {
    height: ASSETS_ITEM_HEIGHT_NEW,
    marginBottom: ROW_MARGIN_BOTTOM,
  },
  renderItemWrapper: {
    height: ASSETS_ITEM_HEIGHT_NEW,
  },
  amountOnlyRow: {
    height: ASSETS_ITEM_HEIGHT_NEW,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenAvatar: {
    marginRight: 12,
  },
  amountOnlyContent: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  amountOnlyInfo: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  tokenSymbol: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
  },
  accountText: {
    color: colorsTurbo['neutral-foot'],
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '400',
  },
  tokenBalance: {
    flexShrink: 0,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'right',
  },
  innerChain: {
    overflow: 'hidden',
  },
}));

export default TokenGroupDetailSheet;

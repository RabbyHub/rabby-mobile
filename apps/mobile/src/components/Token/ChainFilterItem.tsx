import { Pressable, TouchableOpacity, View } from 'react-native';
import type { Chain } from '@/constant/chains';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import ChainIconImage from '../Chain/ChainIconImage';
import CloseBoldSVG from '@/assets2024/icons/common/close-bold-cc.svg';
import { AddressItem } from '@/components2024/AddressItem/AddressItem';
import type { Account } from '@/core/startupServices/preference';
import { Text } from '@/components/Typography';

const FILTER_ITEM_H = 34;

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    chainFilterItem: {
      height: FILTER_ITEM_H,
      borderRadius: 12,
      borderCurve: 'continuous',
      backgroundColor: colorsTurbo['neutral-bg-5'],
      paddingHorizontal: 8,
      gap: 6,

      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },

    chainFilterChainName: {
      color: colorsTurbo['neutral-foot'],
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
      marginHorizontal: 4,
      maxWidth: 80,
    },

    chainFilterItemClose: {
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
  };
});

export default function ChainFilterItem({
  style,
  chainItem,
  onPress,
  onRemoveFilter,
  hideChainText,
}: RNViewProps & {
  chainItem?: Chain | null;
  onPress?: () => void;
  onRemoveFilter?: (item: Chain | null) => void;
  hideChainText?: boolean;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  if (!chainItem) {
    return null;
  }

  return (
    <View style={[styles.chainFilterItem, style]}>
      <Pressable
        hitSlop={10}
        onPress={onPress}
        style={{ flexDirection: 'row', alignItems: 'center' }}>
        <ChainIconImage size={16} chainEnum={chainItem.enum} />
        {!hideChainText && (
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.chainFilterChainName]}>
            {chainItem.name}
          </Text>
        )}
      </Pressable>
      <TouchableOpacity
        hitSlop={10}
        style={styles.chainFilterItemClose}
        onPress={() => {
          // TODO: remove filter
          onRemoveFilter?.(chainItem);
        }}>
        <CloseBoldSVG color={colorsTurbo['neutral-foot']} />
      </TouchableOpacity>
    </View>
  );
}

export function AccountFilterItem({
  filterAccount,
  onRemoveFilter,
}: {
  filterAccount?: Account | null;
  onRemoveFilter?: (account?: Account | null) => void;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle: getAccountFilterItemStyle,
  });

  if (!filterAccount) {
    return null;
  }

  return (
    <AddressItem account={filterAccount}>
      {({ WalletIcon }) => {
        return (
          <View style={styles.filterAccountButton}>
            <WalletIcon style={styles.filterAccountWalletIcon} />
            {/* <Text style={styles.filterAccountAddress}>{aliasName}</Text> */}
            <TouchableOpacity
              hitSlop={10}
              style={styles.filterAccountClose}
              onPress={() => {
                // TODO: remove filter
                onRemoveFilter?.(filterAccount);
              }}>
              <CloseBoldSVG color={colorsTurbo['neutral-foot']} />
            </TouchableOpacity>
          </View>
        );
      }}
    </AddressItem>
  );
}

const getAccountFilterItemStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    filterAccountButton: {
      height: FILTER_ITEM_H,
      borderRadius: 12,
      borderCurve: 'continuous',
      backgroundColor: colorsTurbo['neutral-bg-5'],
      paddingHorizontal: 8,
      gap: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    filterAccountWalletIcon: {
      width: 18,
      height: 18,
      borderRadius: 4,
      borderCurve: 'continuous',
    },
    filterAccountAddress: {
      color: colorsTurbo['neutral-body'],
      fontSize: 14,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
      marginHorizontal: 6,
    },

    filterAccountClose: {
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
  };
});

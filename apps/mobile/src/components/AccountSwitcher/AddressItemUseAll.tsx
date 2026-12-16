import { useCallback, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme2024 } from '@/hooks/theme';
import RcIconCorrectCC from './icons/correct-cc.svg';
import { createGetStyles2024 } from '@/utils/styles';
import type { Account } from '@/core/startupServices/preference';
import { AddressItemSizes } from './AddressItemInPanel';
import { StackedWalletAvatars } from './StackedWalletAvatars';
import { Text } from '@/components/Typography';

export function UseAllAccountsItemInPanel({
  allAccounts = [],
  isSelected,
  style,
  onPress,
}: {
  allAccounts: Account[];
  isSelected?: boolean;
  onPress?: () => void;
} & RNViewProps) {
  const { styles, colors2024, isLight } = useTheme2024({
    getStyle: getUseAllAccountsItemInPanelStyle,
  });
  const { t } = useTranslation();

  const [isPressing, setIsPressing] = useState(false);

  const onPressAddress = useCallback(() => {
    onPress?.();
  }, [onPress]);

  if (!allAccounts.length) {
    console.warn('UseAllAccountsItemInPanel: allAccounts is empty');
    return null;
  }

  const cardSurfaceColor =
    colors2024[isLight ? 'neutral-bg-1' : 'neutral-bg-2'];

  return (
    <TouchableOpacity
      style={StyleSheet.flatten([
        styles.itemContainer,
        style,
        isPressing && styles.containerPressing,
      ])}
      activeOpacity={1}
      onPressIn={() => setIsPressing(true)}
      onPressOut={() => setIsPressing(false)}
      onPress={onPressAddress}>
      <View style={styles.itemInner}>
        <View style={styles.leftArea}>
          <StackedWalletAvatars
            accounts={allAccounts}
            size={24}
            maxCount={3}
            overlap={8}
            borderColor={cardSurfaceColor}
          />
        </View>
        <View style={styles.centerInfo}>
          <Text style={styles.text}>
            {t('component.AccountSelector.allWallets')}
          </Text>
        </View>
        <View style={styles.rightArea}>
          {isSelected && (
            <RcIconCorrectCC
              color={colors2024['green-default']}
              width={16}
              height={16}
            />
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const getUseAllAccountsItemInPanelStyle = createGetStyles2024(ctx => {
  return {
    itemContainer: {
      borderRadius: AddressItemSizes.radiusValue,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderStyle: 'solid',
      borderColor: ctx.isLight
        ? ctx.colors2024['neutral-bg-1']
        : ctx.colors2024['neutral-bg-2'],
      backgroundColor: ctx.isLight
        ? ctx.colors2024['neutral-bg-1']
        : ctx.colors2024['neutral-bg-2'],
      paddingHorizontal: 14,
      paddingVertical: 0,
      position: 'relative',
      height: AddressItemSizes.useAllItemH,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
    },
    containerPressing: {
      borderColor: ctx.colors2024['brand-light-2'],
      backgroundColor: ctx.colors2024['brand-light-1'],
    },
    itemInner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      width: '100%',
      height: 24,
    },
    leftArea: {
      flexShrink: 0,
      flexDirection: 'row',
      justifyContent: 'flex-start',
      alignItems: 'center',
      height: '100%',
      marginRight: 12,
    },
    centerInfo: {
      flexShrink: 1,
      width: '100%',
      flexDirection: 'row',
      justifyContent: 'flex-start',
      alignItems: 'center',
    },
    text: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 17,
      fontStyle: 'normal',
      fontWeight: '700',
      lineHeight: 22,
      color: ctx.colors2024['neutral-title-1'],
    },
    rightArea: {
      flexShrink: 0,
      justifyContent: 'center',
      alignItems: 'center',
      height: '100%',
    },
  };
});

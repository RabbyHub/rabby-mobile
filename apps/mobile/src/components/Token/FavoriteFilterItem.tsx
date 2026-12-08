import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import RcIconFavorite from '@/assets2024/icons/home/favorite.svg';

export type FavoriteFilterType = 'all' | 'favorite';

interface FavoriteFilterItemProps {
  value: FavoriteFilterType;
  onChange: (value: FavoriteFilterType) => void;
  style?: any;
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 31,
      gap: 8,
    },
    filterButton: {
      height: 29,
      width: 42,
      borderRadius: 8,
      borderCurve: 'continuous',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colorsTurbo['neutral-bg-5'],
      borderWidth: 1,
      borderColor: 'transparent',
    },
    filterButtonActive: {
      backgroundColor: colorsTurbo['brand-light-1'],
      borderColor: colorsTurbo['brand-disable'],
    },
    filterButtonText: {
      color: colorsTurbo['neutral-body'],
      fontSize: 14,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
    filterButtonTextActive: {
      color: colorsTurbo['brand-default'],
    },
    favoriteIcon: {
      width: 18,
      height: 18,
    },
  };
});

export default function FavoriteFilterItem({
  value,
  onChange,
  style,
}: FavoriteFilterItemProps) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <View style={[styles.container, style]}>
      <TouchableOpacity
        style={[
          styles.filterButton,
          value === 'favorite' && styles.filterButtonActive,
        ]}
        onPress={() => onChange(value === 'favorite' ? 'all' : 'favorite')}>
        <RcIconFavorite
          width={18}
          height={18}
          style={styles.favoriteIcon}
          color={colorsTurbo['orange-default']}
        />
      </TouchableOpacity>
    </View>
  );
}

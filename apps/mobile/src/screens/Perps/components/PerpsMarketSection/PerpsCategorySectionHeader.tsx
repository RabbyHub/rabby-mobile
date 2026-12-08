import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import RcArrowRight2CC from '@/assets2024/icons/copyTrading/IconRrightArrowCC.svg';
import RcIconSearchCC from '@/assets2024/icons/perps/IconSearchCC.svg';
import { naviPush } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { PerpsCategoryConfig } from '../../constants/perpsCategories';

export const PerpsCategorySectionHeader: React.FC<{
  cfg: PerpsCategoryConfig;
}> = ({ cfg }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const handlePress = () => {
    naviPush(RootNames.StackTransaction, {
      screen: RootNames.PerpsSearch,
      params: {
        initialTab: cfg.id,
        openFromSource: 'searchPerps',
        autoFocus: false,
      },
    });
  };

  // Same destination as the title, but with the search input focused: the
  // search page opens on this module's own category tab.
  const handleSearchPress = () => {
    naviPush(RootNames.StackTransaction, {
      screen: RootNames.PerpsSearch,
      params: {
        initialTab: cfg.id,
        openFromSource: 'searchPerps',
        autoFocus: true,
      },
    });
  };

  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.touchable}
        hitSlop={8}
        onPress={handlePress}>
        <Text style={styles.title}>{cfg.label}</Text>
        <RcArrowRight2CC
          width={16}
          height={16}
          color={colorsTurbo['neutral-title-1']}
        />
      </TouchableOpacity>
      <TouchableOpacity hitSlop={8} onPress={handleSearchPress}>
        <RcIconSearchCC
          width={18}
          height={18}
          color={colorsTurbo['neutral-foot']}
        />
      </TouchableOpacity>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  row: {
    marginTop: 30,
    marginBottom: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  touchable: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
}));

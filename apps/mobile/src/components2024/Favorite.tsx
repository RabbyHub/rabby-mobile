import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import RcIconFavorite from '@/assets2024/icons/home/favorite.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

export const Favorite = ({
  favorite,
  handlePressFavorite,
  style,
}: {
  favorite: boolean;
  handlePressFavorite: () => void;
  style?: StyleProp<ViewStyle>;
}) => {
  const { colorsTurbo } = useThemeTurbo();
  return (
    <Pressable
      style={style}
      onPress={e => {
        e.stopPropagation();
        handlePressFavorite();
      }}
      hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}>
      <RcIconFavorite
        width={22}
        height={21}
        color={
          favorite ? colorsTurbo['orange-default'] : colorsTurbo['neutral-line']
        }
      />
    </Pressable>
  );
};

export const FavoriteTag = ({ style }: { style?: StyleProp<ViewStyle> }) => {
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
  return (
    <View style={[styles.favoriteTag, style]}>
      <RcIconFavorite
        width={13}
        height={12}
        color={colorsTurbo['orange-default']}
      />
    </View>
  );
};
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    favoriteTag: {
      backgroundColor: colorsTurbo['orange-light-1'],
      width: 34.6,
      height: 18,
      justifyContent: 'center',
      alignItems: 'center',
      borderTopRightRadius: 16,
      borderBottomLeftRadius: 16,
      borderCurve: 'continuous',
    },
  };
});

import { TouchableOpacity } from 'react-native';
import RcIconFavorite from '@/assets2024/icons/perps/PerpsSimpleAccount/favorite.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { useTranslation } from 'react-i18next';
import {
  addFavoriteMarket,
  perpsStore,
  removeFavoriteMarket,
} from '@/hooks/perps/usePerpsStore';

interface Props {
  marketName: string;
}

export const PerpsFavoriteButton: React.FC<Props> = ({ marketName }) => {
  const { colorsTurbo } = useThemeTurbo();
  const { t } = useTranslation();
  const isFavorite = perpsStore(s =>
    s.favoriteMarkets.includes(marketName.toUpperCase()),
  );
  const handlePress = () => {
    if (isFavorite) {
      removeFavoriteMarket(marketName);
    } else {
      addFavoriteMarket(marketName);
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={t(
        isFavorite
          ? 'page.perps.pro.marketSelector.removeFavorite'
          : 'page.perps.pro.marketSelector.addFavorite',
        { pair: marketName },
      )}
      accessibilityState={{ selected: isFavorite }}
      hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}>
      <RcIconFavorite
        width={24}
        height={24}
        color={
          isFavorite
            ? colorsTurbo['orange-default']
            : colorsTurbo['neutral-line']
        }
      />
    </TouchableOpacity>
  );
};

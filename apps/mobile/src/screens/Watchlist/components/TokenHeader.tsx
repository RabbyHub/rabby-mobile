import React, { useCallback } from 'react';
import { View, Pressable } from 'react-native';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import RcIconArrowDownCC from '@/assets2024/icons/watchlist/sort.svg';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

export type SortState = 'desc' | 'asc' | 'default';

interface TokenHeaderProps {
  changeSort: SortState;
  onChangeSort: () => void;
  fdvSort: SortState;
  onFdvSort: () => void;
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  headerCell: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenCell: {
    flex: 2,
  },
  tokenCompoundCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  changeCell: {
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  headerText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  headerTextActive: {
    fontWeight: '700',
    color: colorsTurbo['brand-default'],
  },
  iconWrap: {
    marginLeft: 4,
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 1,
  },
  icon: {
    width: 4,
    height: 3,
  },
  iconUp: {
    transform: [{ rotate: '180deg' }],
  },
}));

const WatchListHeader: React.FC<TokenHeaderProps> = ({
  changeSort,
  onChangeSort,
  fdvSort,
  onFdvSort,
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  const getArrowColor = useCallback(
    (sort: SortState, direction: 'asc' | 'desc') => {
      if (sort === direction) {
        return colorsTurbo['brand-default'];
      }
      return colorsTurbo['neutral-info'];
    },
    [colorsTurbo],
  );

  const getTextStyle = useCallback(
    (sort: SortState) => {
      if (sort === 'default') {
        return styles.headerText;
      }
      return [styles.headerText, styles.headerTextActive];
    },
    [styles.headerText, styles.headerTextActive],
  );

  const renderArrows = useCallback(
    (sort: SortState) => (
      <View style={styles.iconWrap}>
        <RcIconArrowDownCC
          style={[styles.icon, styles.iconUp]}
          color={getArrowColor(sort, 'asc')}
        />
        <RcIconArrowDownCC
          style={styles.icon}
          color={getArrowColor(sort, 'desc')}
        />
      </View>
    ),
    [getArrowColor, styles.icon, styles.iconUp, styles.iconWrap],
  );

  return (
    <View style={styles.headerRow}>
      <View style={[styles.headerCell, styles.tokenCell]}>
        <View style={styles.tokenCompoundCell}>
          <Text style={styles.headerText}>{t('global.Token')}</Text>
          <Text style={styles.headerText}>/</Text>
          <Pressable style={styles.headerCell} hitSlop={10} onPress={onFdvSort}>
            <Text style={getTextStyle(fdvSort)}>
              {t('page.meme.tokenHeader.fdv')}
            </Text>
            {renderArrows(fdvSort)}
          </Pressable>
        </View>
      </View>
      <Pressable
        style={[styles.headerCell, styles.changeCell]}
        hitSlop={10}
        onPress={onChangeSort}>
        <Text style={getTextStyle('default')}>
          {t('page.watchlist.tokenHeader.price')}
        </Text>
        <Text style={getTextStyle('default')}>/</Text>
        <Text style={getTextStyle(changeSort)}>
          {t('page.watchlist.tokenHeader.change')}
        </Text>
        {renderArrows(changeSort)}
      </Pressable>
    </View>
  );
};

export default WatchListHeader;

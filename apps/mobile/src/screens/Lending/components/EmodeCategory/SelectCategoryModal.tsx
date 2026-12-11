import React, { useCallback, useMemo } from 'react';

import { useTranslation } from 'react-i18next';
import { Keyboard, View } from 'react-native';

import AutoLockView from '@/components/AutoLockView';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { useGetBinaryMode, useThemeTurbo } from '@/hooks/theme';
import { BottomSheetHandlableView } from '@/components/customized/BottomSheetHandle';

import CategoryItem from './CategoryItem';
import { EmodeCategory } from '../../type';
import { useMode } from '../../hooks/useMode';
import {
  useFormattedPoolReservesAndIncentivesAtom,
  useLendingISummary,
} from '../../hooks';
import { isEModeCategoryAvailable } from '../../utils/emode';
import { Text } from '@/components/Typography';

export type EModeCategoryDisplay = EmodeCategory & {
  available: boolean; // indicates if the user can enter this category
};

interface IProps {
  value?: number;
  /** @deprecated */
  titleText?: string;
  onChange: (categoryId: number) => void;
}
const FOOTER_COMPONENT_HEIGHT = 32;
export default function SelectCategoryModal({ value, onChange }: IProps) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const { iUserSummary } = useLendingISummary();
  const formattedPoolReserves = useFormattedPoolReservesAndIncentivesAtom();
  const { eModes } = useMode();
  const eModeCategories: Record<number, EModeCategoryDisplay> = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(eModes).map(([key, _value]) => [
          key,
          {
            ..._value,
            available: iUserSummary
              ? isEModeCategoryAvailable(
                  iUserSummary,
                  _value,
                  formattedPoolReserves,
                )
              : false,
          },
        ]),
      ),
    [eModes, formattedPoolReserves, iUserSummary],
  );
  const sortedEModeCategories = useMemo(() => {
    return Object.values(eModeCategories)
      .filter(emode => emode.id !== 0 && emode.label !== 'USYC GHO')
      .sort((a, b) => {
        if (a.available !== b.available) {
          return a.available ? -1 : 1;
        }

        return a.id - b.id;
      });
  }, [eModeCategories]);

  const isDark = useGetBinaryMode() === 'dark';

  const ListHeaderComponent = useCallback(() => {
    return (
      <View style={styles.headerContainer}>
        <Text style={styles.headerText}>
          {t('page.Lending.manageEmode.categorySelector.header.asset')}
        </Text>
        <Text style={styles.headerText}>{t('page.Lending.maxLtv')}</Text>
      </View>
    );
  }, [styles.headerContainer, styles.headerText, t]);

  return (
    <AutoLockView
      style={{
        ...styles.container,
        backgroundColor: isDark
          ? colorsTurbo['neutral-bg-1']
          : colorsTurbo['neutral-bg-0'],
      }}>
      <BottomSheetHandlableView>
        <View style={{ ...styles.titleView, ...styles.titleViewWithText }}>
          <View style={styles.titleTextWrapper}>
            <Text style={styles.titleText}>
              {t('page.Lending.manageEmode.categorySelector.label')}
            </Text>
          </View>
        </View>
      </BottomSheetHandlableView>

      <View style={[styles.chainListWrapper]}>
        <BottomSheetFlatList<EModeCategoryDisplay>
          data={sortedEModeCategories}
          onScrollBeginDrag={() => {
            Keyboard.dismiss();
          }}
          style={styles.flatList}
          ListFooterComponent={
            <View style={{ height: FOOTER_COMPONENT_HEIGHT }} />
          }
          ListHeaderComponent={ListHeaderComponent}
          keyExtractor={item => item.id.toString()}
          renderItem={({ item, index }) => {
            const isSectionFirst = index === 0;
            const isSectionLast =
              index === (Object.values(eModes)?.length || 0) - 1;
            return (
              <View
                style={[
                  isSectionFirst && styles.sectionFirst,
                  isSectionLast && styles.sectionLast,
                ]}>
                <CategoryItem
                  title={item.label}
                  available={item.available}
                  ltv={item.ltv}
                  isSelected={item.id === value}
                  onPress={() => onChange(item.id)}
                />
              </View>
            );
          }}
        />
      </View>
    </AutoLockView>
  );
}

const RADIUS_VALUE = 24;

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    height: '100%',
    paddingHorizontal: 16,
  },
  titleText: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 20,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
    lineHeight: 24,
  },
  titleTextWrapper: {
    flex: 1,
  },

  chainListWrapper: {
    flexShrink: 1,
    height: '100%',
  },

  titleView: {
    display: 'flex',
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },

  titleViewWithText: {
    marginBottom: 34,
  },
  flatList: {
    paddingHorizontal: 0,
  },
  sectionFirst: {
    borderTopLeftRadius: RADIUS_VALUE,
    borderTopRightRadius: RADIUS_VALUE,
    borderCurve: 'continuous',
  },
  sectionLast: {
    borderBottomLeftRadius: RADIUS_VALUE,
    borderBottomRightRadius: RADIUS_VALUE,
    borderCurve: 'continuous',
  },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  headerText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
}));

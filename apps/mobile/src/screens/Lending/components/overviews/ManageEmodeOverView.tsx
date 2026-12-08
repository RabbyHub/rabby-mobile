import React, { useMemo } from 'react';
import { RoundedFontStyles } from '@/core/utils/fonts';

import { useTranslation } from 'react-i18next';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { formatUserSummary } from '@aave/math-utils';
import { formatPercent } from '@/screens/TokenDetail/util';
import RcIconCorrectCC from '@/assets2024/icons/common/checked-cc.svg';
import WarningFillCC from '@/assets2024/icons/common/WarningFill-cc.svg';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import RcIconIncorrectCC from '@/assets2024/icons/common/close-bold-cc.svg';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';

import TokenIcon from '../TokenIcon';
import { isHFEmpty } from '../../utils';
import { useMode } from '../../hooks/useMode';
import { useLendingISummary } from '../../hooks';
import HealthFactorText from '../HealthFactorText';
import { CategorySelector } from '../EmodeCategory/CategorySelector';
import { Text } from '@/components/Typography';
import { BOTTOM_BUTTON_BOTTOM_OFFSET } from '@/constant/layout';

export const PairTable = ({
  data,
  style,
}: {
  data: {
    underlyingAsset: string;
    symbol: string;
    iconSymbol: string;
    collateral: boolean;
    borrowable: boolean;
  }[];
  style?: StyleProp<ViewStyle>;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  if (!data?.length) {
    return null;
  }

  return (
    <View style={[styles.table, style]}>
      <View style={styles.tableHeader}>
        <Text style={[styles.tableCell, styles.headerCell, styles.leftCell]}>
          {t('page.Lending.manageEmode.overview.row.asset')}
        </Text>
        <Text style={[styles.tableCell, styles.headerCell]}>
          {t('page.Lending.manageEmode.overview.row.collateral')}
        </Text>
        <Text style={[styles.tableCell, styles.headerCell]}>
          {t('page.Lending.manageEmode.overview.row.borrowable')}
        </Text>
      </View>
      <View style={styles.tableBody}>
        {data?.map(item => (
          <View style={styles.tableRow} key={item.underlyingAsset}>
            <View style={styles.tableCell}>
              <View style={styles.assetAvatarContainer}>
                <TokenIcon
                  size={24}
                  tokenSymbol={item.iconSymbol}
                  chainSize={0}
                />
                <Text
                  style={styles.symbol}
                  numberOfLines={1}
                  ellipsizeMode="tail">
                  {item.symbol}
                </Text>
              </View>
            </View>
            <View style={[styles.tableCell, styles.iconContainer]}>
              {item.collateral ? (
                <RcIconCorrectCC
                  color={colorsTurbo['green-default']}
                  width={16}
                  height={16}
                />
              ) : (
                <RcIconIncorrectCC
                  color={colorsTurbo['red-default']}
                  width={16}
                  height={16}
                />
              )}
            </View>
            <View style={[styles.tableCell, styles.iconContainer]}>
              {item.borrowable ? (
                <RcIconCorrectCC
                  color={colorsTurbo['green-default']}
                  width={16}
                  height={16}
                />
              ) : (
                <RcIconIncorrectCC
                  color={colorsTurbo['red-default']}
                  width={16}
                  height={16}
                />
              )}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

const ManageEmodeOverView: React.FC<{
  selectedCategoryId?: number;
  disabled?: boolean;
  newSummary: ReturnType<typeof formatUserSummary>;
  onSelectCategory?: (categoryId: number) => void;
  isUnAvailable?: boolean;
}> = ({
  selectedCategoryId,
  onSelectCategory,
  disabled: disableEmode,
  newSummary,
  isUnAvailable,
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const { eModes } = useMode();

  const { iUserSummary } = useLendingISummary();

  const handleMaxLTVDescription = () => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.DESCRIPTION,
      title: '',
      titleStyle: {
        marginTop: 0,
        ...RoundedFontStyles.heavy,
      },
      sectionStyle: {
        marginTop: 8,
      },
      sectionDescStyle: {
        lineHeight: 20,
      },
      sections: [
        {
          description: t('page.Lending.modalDesc.maxLTV'),
        },
      ],
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        snapPoints: [308],
      },
      allowAndroidHarewareBack: true,
      nextButtonProps: {
        title: t('page.Lending.gotIt'),
        onPress: () => {
          removeGlobalBottomSheetModalTurbo(modalId);
        },
        containerStyle: {
          position: 'absolute',
          bottom: BOTTOM_BUTTON_BOTTOM_OFFSET,
          width: '100%',
        },
      },
    });
  };
  const healthFactor = useMemo(() => {
    return iUserSummary?.healthFactor || '';
  }, [iUserSummary?.healthFactor]);

  // Shown only if the user has a collateral asset which is changing in LTV
  const showLTVChange = useMemo(() => {
    return (
      iUserSummary?.currentLoanToValue !== '0' &&
      Number(newSummary.currentLoanToValue).toFixed(3) !==
        Number(iUserSummary?.currentLoanToValue).toFixed(3)
    ); // Comparing without rounding causes stuttering, LTVs update asyncronously
  }, [iUserSummary?.currentLoanToValue, newSummary.currentLoanToValue]);

  const afterHealthFactor = useMemo(() => {
    return newSummary?.healthFactor || '';
  }, [newSummary?.healthFactor]);

  const isEmptyHF = useMemo(() => {
    return (
      isHFEmpty(Number(healthFactor || '0')) &&
      isHFEmpty(Number(afterHealthFactor || '0'))
    );
  }, [afterHealthFactor, healthFactor]);

  const ltvLineContent = useMemo(() => {
    if (disableEmode || !selectedCategoryId) {
      return showLTVChange
        ? `${formatPercent(
            Number(iUserSummary?.currentLoanToValue || '0'),
          )} → ${formatPercent(Number(newSummary.currentLoanToValue || '0'))}`
        : formatPercent(Number(newSummary.currentLoanToValue));
    }
    const targetMode = eModes[selectedCategoryId];
    return showLTVChange
      ? `${formatPercent(
          Number(iUserSummary?.currentLoanToValue || '0'),
        )} → ${formatPercent(Number(targetMode?.ltv) / 10000)}`
      : formatPercent(Number(targetMode?.ltv) / 10000);
  }, [
    disableEmode,
    selectedCategoryId,
    eModes,
    showLTVChange,
    iUserSummary?.currentLoanToValue,
    newSummary.currentLoanToValue,
  ]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>{t('page.Lending.popup.title')}</Text>
      <View style={styles.content}>
        <View style={[styles.item, styles.categoryContainer]}>
          <Text style={styles.title}>
            {t('page.Lending.manageEmode.overview.title')}
          </Text>
          <View style={styles.availableValueContainer}>
            <CategorySelector
              label={
                selectedCategoryId ? eModes[selectedCategoryId]?.label : ''
              }
              onChange={categoryId => onSelectCategory?.(categoryId)}
              value={selectedCategoryId}
              isUnAvailable={isUnAvailable}
            />
            {isUnAvailable ? (
              <Text style={styles.desc}>
                {t('page.Lending.manageEmode.categorySelector.desc')}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.item, styles.apyContainer]}>
          <View style={styles.maxLtvContainer}>
            <Text style={styles.title}>{t('page.Lending.maxLtv')}</Text>
            <Pressable hitSlop={20} onPress={handleMaxLTVDescription}>
              <WarningFillCC
                width={12}
                height={12}
                color={colorsTurbo['neutral-info']}
              />
            </Pressable>
          </View>
          <Text style={styles.ltv}>{ltvLineContent}</Text>
        </View>

        {!isEmptyHF && (
          <View style={[styles.item, styles.hfContainer]}>
            <Text style={styles.title}>{t('page.Lending.hf')}</Text>
            <Text style={styles.hfValue}>
              {afterHealthFactor ? (
                <>
                  <HealthFactorText
                    limitless={healthFactor === '-1'}
                    healthFactor={healthFactor}
                  />
                  <Text style={styles.arrow}>→</Text>
                  <HealthFactorText
                    limitless={afterHealthFactor === '-1'}
                    healthFactor={afterHealthFactor}
                  />
                </>
              ) : (
                <HealthFactorText healthFactor={healthFactor} />
              )}
            </Text>
          </View>
        )}
        <View
          style={[
            styles.item,
            styles.hfDescContainer,
            isHFEmpty(Number(healthFactor || '0')) && styles.hidden,
          ]}>
          <Text style={styles.hfDesc}>
            {t('page.Lending.popup.liquidationAt')}
          </Text>
        </View>
        {!disableEmode && (
          <PairTable
            data={
              selectedCategoryId ? eModes[selectedCategoryId]?.assets || [] : []
            }
          />
        )}
      </View>
    </View>
  );
};

export default ManageEmodeOverView;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    width: '100%',
    marginTop: 24,
  },
  header: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  content: {
    marginTop: 12,
    paddingVertical: 16,
    paddingTop: 20,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  item: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  categoryContainer: {
    flexDirection: 'column',
    gap: 12,
  },
  maxLtvContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    color: colorsTurbo['neutral-foot'],
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  availableValueContainer: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
  },
  desc: {
    fontWeight: '400',
    fontSize: 16,
    lineHeight: 24,
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  apyContainer: {
    marginTop: 26,
  },
  ltv: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  hfContainer: {
    gap: 6,
    marginTop: 26,
  },
  hidden: {
    display: 'none',
  },
  hfValue: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  hfDesc: {
    color: colorsTurbo['neutral-body'],
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  hfDescContainer: {
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  arrow: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  table: {
    marginTop: 12,
  },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    paddingHorizontal: 12,
    borderRadius: 6,
    borderCurve: 'continuous',
    paddingVertical: 8,
  },
  tableBody: {
    marginTop: 12,
    gap: 24,
  },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tableCell: {
    flex: 1,
    textAlign: 'center',
  },
  assetAvatarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
  },
  leftCell: {
    textAlign: 'left',
  },
  headerCell: {
    fontWeight: '500',
    fontSize: 12,
    lineHeight: 16,
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
  },
  symbol: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    maxWidth: 100,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

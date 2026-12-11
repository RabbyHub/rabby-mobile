import React, { useMemo } from 'react';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { Pressable, View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { PopupDetailProps } from '../../type';
import { isHFEmpty } from '../../utils';
import WarningFillCC from '@/assets2024/icons/common/WarningFill-cc.svg';
import HealthFactorText from '../HealthFactorText';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { useTranslation } from 'react-i18next';
import { formatNetworth } from '@/utils/math';
import IsolatedTag from '../IsolatedTag';
import { formatApy } from '../../utils/format';
import { getSupplyCapData } from '../../utils/supply';
import {
  getAssetCollateralType,
  getCollateralState,
} from '../../utils/collateral';
import { Text } from '@/components/Typography';
import { BOTTOM_BUTTON_BOTTOM_OFFSET } from '@/constant/layout';

const SupplyActionOverView: React.FC<
  PopupDetailProps & {
    afterHF?: string;
    afterAvailable?: string;
  }
> = ({ reserve, userSummary, afterHF, afterAvailable }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { availableBorrowsUSD = '0', healthFactor = '0' } = userSummary;
  const { t } = useTranslation();

  const apyText = useMemo(() => {
    return formatApy(Number(reserve?.reserve?.supplyAPY || '0'));
  }, [reserve?.reserve?.supplyAPY]);

  const availableText = useMemo(() => {
    return `${formatNetworth(Number(availableBorrowsUSD || '0'))}`;
  }, [availableBorrowsUSD]);

  const [canBeEnabledAsCollateral, collateralState] = useMemo(() => {
    const { supplyCapReached } = getSupplyCapData(reserve);
    const collateralType = getAssetCollateralType(
      reserve,
      userSummary.totalCollateralUSD,
      userSummary.isInIsolationMode,
      supplyCapReached,
    );
    return getCollateralState({ collateralType });
  }, [reserve, userSummary]);

  const handleSupplyDescription = () => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.DESCRIPTION,
      title: t('page.Lending.modalDesc.availableToBorrow'),
      titleStyle: {
        marginTop: 12,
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
          description: t('page.Lending.modalDesc.maxAmount'),
        },
      ],
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        snapPoints: [308],
      },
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

  return (
    <View style={styles.container}>
      <Text style={styles.header}>{t('page.Lending.popup.title')}</Text>
      <View style={styles.content}>
        <View style={styles.item}>
          <Text style={styles.title}>
            {t('page.Lending.supplyDetail.availableToBorrow')}
          </Text>
          <View style={styles.availableValueContainer}>
            <Text style={styles.availableValue}>
              {afterAvailable
                ? `${availableText} → ${formatNetworth(
                    Number(afterAvailable || '0'),
                  )}`
                : availableText}
            </Text>
            <Pressable hitSlop={20} onPress={handleSupplyDescription}>
              <WarningFillCC
                width={12}
                height={12}
                color={colorsTurbo['neutral-info']}
              />
            </Pressable>
          </View>
        </View>

        <View style={[styles.item, styles.apyContainer]}>
          <Text style={styles.title}>
            {t('page.Lending.supplyDetail.supplyAPY')}
          </Text>
          <Text style={styles.apy}>{apyText}</Text>
        </View>

        <View style={[styles.item, styles.apyContainer]}>
          <View style={styles.collateralizationContainer}>
            <Text style={styles.title}>
              {t('page.Lending.supplyDetail.collateralization')}
            </Text>
            {reserve?.reserve?.isIsolated && <IsolatedTag />}
          </View>
          <View style={styles.availableValueContainer}>
            <Text
              style={[
                styles.collateralizationValue,
                canBeEnabledAsCollateral ? styles.enabled : styles.unavailable,
              ]}>
              {' • '}
              {collateralState}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.item,
            styles.hfContainer,
            isHFEmpty(Number(healthFactor || '0')) && styles.hidden,
          ]}>
          <Text style={styles.title}>{t('page.Lending.hf')}</Text>
          <Text style={styles.hfValue}>
            {afterHF ? (
              <>
                <HealthFactorText healthFactor={healthFactor} />
                <Text style={styles.arrow}>→</Text>
                <HealthFactorText healthFactor={afterHF} />
              </>
            ) : (
              <HealthFactorText healthFactor={healthFactor} />
            )}
          </Text>
        </View>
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
      </View>
    </View>
  );
};

export default SupplyActionOverView;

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
  title: {
    color: colorsTurbo['neutral-foot'],
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  availableValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  apyContainer: {
    marginTop: 26,
  },
  collateralizationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  availableValue: {
    textAlign: 'right',
    flex: 1,
    color: colorsTurbo['neutral-title-1'],
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  collateralizationValue: {
    textAlign: 'right',
    flex: 1,
    color: colorsTurbo['neutral-title-1'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  enabled: {
    color: colorsTurbo['green-default'],
  },
  unavailable: {
    color: colorsTurbo['red-default'],
  },
  apy: {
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
}));

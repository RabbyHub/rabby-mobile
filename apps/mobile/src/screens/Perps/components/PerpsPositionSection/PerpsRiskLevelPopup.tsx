import React, { useEffect, useMemo, useRef } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Trans, useTranslation } from 'react-i18next';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import RcImgTipsLightCC from '@/assets2024/icons/perps/ImgTipsLightCC.svg';
import RcIconCloseCC from '@/assets2024/icons/perps/IconCloseCC.svg';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import AutoLockView from '@/components/AutoLockView';
import { splitNumberByStep } from '@/utils/number';
import { Text } from '@/components/Typography';
import { Tip } from '@/components';
import { RcIconInfoCC } from '@/assets/icons/common';

const formatPct = (v: number) => `${(v * 100).toFixed(2)}%`;

interface PerpsRiskLevelPopupProps {
  visible: boolean;
  onClose: () => void;
  distanceLiquidation: number;
  pxDecimals: number;
  currentPrice: number;
  liquidationPrice: number;
  isCross: boolean;
  direction: 'Long' | 'Short';
}

export const PerpsRiskLevelPopup: React.FC<PerpsRiskLevelPopupProps> = ({
  visible,
  onClose,
  distanceLiquidation,
  currentPrice,
  liquidationPrice,
  pxDecimals,
  isCross,
  direction,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { styles, colorsTurbo, isLight } = useThemeTurbo({
    getStyle: getStyles,
  });
  const { t } = useTranslation();

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}
      onDismiss={onClose}
      enableDynamicSizing>
      <BottomSheetView>
        <AutoLockView style={styles.container}>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <RcIconCloseCC
              width={20}
              height={20}
              color={colorsTurbo['neutral-secondary']}
            />
          </TouchableOpacity>
          <View style={styles.imgContainer}>
            <RcImgTipsLightCC
              width={35}
              height={35}
              color={colorsTurbo['neutral-info']}
            />
          </View>
          <Text style={styles.title}>
            {t('page.perps.PerpsRiskPopup.distanceLabel')}
          </Text>

          <View style={styles.priceList}>
            <View style={styles.priceItem}>
              <Text style={styles.priceLabel}>
                {t('page.perps.PerpsRiskPopup.currentPrice')}
              </Text>
              <Text style={styles.priceValue}>
                ${splitNumberByStep(currentPrice.toFixed(pxDecimals))}
              </Text>
            </View>
            <View style={styles.priceItem}>
              <View style={styles.liquidationPriceContainer}>
                <Text style={styles.priceLabel}>
                  {t('page.perps.PerpsRiskPopup.liquidationPrice')}
                </Text>
                {isCross && (
                  <Tip
                    content={t('page.perpsDetail.PerpsPosition.crossTips')}
                    placement="top">
                    <View style={styles.crossTag}>
                      <Text style={styles.crossText}>
                        {t('page.perpsDetail.PerpsPosition.cross')}
                      </Text>
                      <RcIconInfoCC
                        width={12}
                        height={12}
                        color={colorsTurbo['neutral-info']}
                      />
                    </View>
                  </Tip>
                )}
              </View>
              <Text style={styles.priceValue}>
                ${splitNumberByStep(liquidationPrice.toFixed(pxDecimals))}
              </Text>
            </View>
            <View style={styles.priceItem}>
              <View style={styles.distanceCard}>
                <Text style={styles.desc}>
                  <Trans
                    t={t}
                    i18nKey={
                      direction === 'Long'
                        ? 'page.perps.PerpsRiskPopup.liqDistanceTipsLong'
                        : 'page.perps.PerpsRiskPopup.liqDistanceTipsShort'
                    }
                    values={{ distance: formatPct(distanceLiquidation) }}
                    components={{
                      1: <Text style={styles.strong} />,
                    }}
                  />
                </Text>
              </View>
            </View>
          </View>
        </AutoLockView>
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  crossText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  crossTag: {
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    flexDirection: 'row',
    height: 18,
    gap: 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-5'],
  },
  liquidationPriceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  closeButton: {
    position: 'absolute',
    right: 20,
    top: 0,
    zIndex: 1,
  },
  imgContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    marginBottom: 16,
  },
  subtitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
    marginBottom: 20,
  },
  gaugeContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    position: 'relative',
    height: 145,
  },
  desc: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
  strong: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    color: colorsTurbo['neutral-body'],
  },
  riskLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    position: 'absolute',
    bottom: 0,
    textAlign: 'center',
  },
  distanceCard: {
    borderRadius: 6,
    borderCurve: 'continuous',
    paddingTop: 10,
    paddingBottom: 10,
    flex: 1,
    backgroundColor: colorsTurbo['neutral-bg-5'],
  },
  distanceLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanceLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  distanceValue: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '800',
  },
  priceList: {
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingTop: 12,
    paddingBottom: 16,
    gap: 12,
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  priceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  priceLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  priceValue: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
}));

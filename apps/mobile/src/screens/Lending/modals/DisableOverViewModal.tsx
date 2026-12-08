import React, { useCallback } from 'react';
import { RoundedFontStyles } from '@/core/utils/fonts';

import { noop } from 'lodash';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useThemeTurbo } from '@/hooks/theme';
import { Button } from '@/components2024/Button';
import AutoLockView from '@/components/AutoLockView';
import { createGetStylesTurbo } from '@/utils/styles';

import { useMode } from '../hooks/useMode';
import { PairTable } from '../components/overviews/ManageEmodeOverView';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { CategorySelector } from '../components/EmodeCategory/CategorySelector';
import WarningFillCC from '@/assets2024/icons/common/WarningFill-cc.svg';
import { formatPercent } from '@/screens/TokenDetail/util';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_BOTTOM_OFFSET,
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

const DisableEmodeOverviewModal = ({ onClose }: { onClose: () => void }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const { emodeCategoryId, eModes, currentEmode } = useMode();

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

  const handlePressManageEMode = useCallback(async () => {
    const id = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.MANAGE_EMODE_FULL,
      allowAndroidHarewareBack: true,
      bottomSheetModalProps: {
        rootViewType: 'View',
        enableContentPanningGesture: true,
        snapPoints: [550],
      },
      onClose: () => {
        removeGlobalBottomSheetModalTurbo(id);
      },
    });
    onClose?.();
  }, [onClose]);

  return (
    <AutoLockView as="View" style={styles.container}>
      <BottomSheetScrollView
        showsHorizontalScrollIndicator
        style={styles.scrollableBlock}
        contentContainerStyle={[styles.contentContainer]}>
        <Text style={styles.headerTitle}>
          {t('page.Lending.manageEmode.guide.title')}
        </Text>
        <Text style={styles.description}>
          {t('page.Lending.manageEmode.guide.description')}
        </Text>
        <View style={styles.categoryContainer}>
          <CategorySelector
            label={emodeCategoryId ? eModes[emodeCategoryId]?.label : ''}
            onChange={noop}
            style={styles.categorySelector}
            value={emodeCategoryId}
            disable
          />
          <View style={[styles.item]}>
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
            <Text style={styles.ltv}>
              {formatPercent(Number(currentEmode?.ltv || '0') / 10000)}
            </Text>
          </View>
          <PairTable
            data={currentEmode ? currentEmode?.assets || [] : []}
            style={styles.table}
          />
        </View>
      </BottomSheetScrollView>
      <View style={[styles.buttonContainer]}>
        <Button
          loadingType="circle"
          showTextOnLoading
          type="aave"
          containerStyle={styles.fullWidthButton}
          height={BOTTOM_BUTTON_SINGLE_HEIGHT}
          titleStyle={[BOTTOM_BUTTON_TITLE_STYLE]}
          onPress={() => handlePressManageEMode()}
          title={t('page.Lending.manageEmode.disableTitle')}
        />
      </View>
    </AutoLockView>
  );
};

export default DisableEmodeOverviewModal;

const getStyles = createGetStylesTurbo(ctx => ({
  container: {
    paddingBottom: 0,
    height: '100%',
    position: 'relative',
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
  },
  scrollableBlock: {
    flex: 1,
    height: '100%',
  },
  contentContainer: {
    paddingHorizontal: 25,
    paddingBottom: 120,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 28,
    color: ctx.colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  title: {
    color: ctx.colorsTurbo['neutral-secondary'],
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    paddingHorizontal: 25,
    color: ctx.colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    marginTop: 8,
    textAlign: 'center',
  },
  buttonContainer: {
    position: 'absolute',
    paddingHorizontal: 25,
    bottom: 0,
    height:
      12 +
      BOTTOM_BUTTON_SINGLE_HEIGHT +
      getBottomButtonBottomOffset(ctx.safeAreaInsets.bottom),
    paddingTop: 12,
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
  },
  fullWidthButton: {
    flex: 1,
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
  },
  item: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  table: {
    marginTop: 2,
  },
  maxLtvContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ltv: {
    color: ctx.colorsTurbo['neutral-title-1'],
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  categoryContainer: {
    borderWidth: 1,
    borderColor: ctx.colorsTurbo['neutral-line'],
    gap: 24,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 16,
    paddingHorizontal: 20,
    marginTop: 8,
  },
  categorySelector: {
    width: '100%',
  },
}));

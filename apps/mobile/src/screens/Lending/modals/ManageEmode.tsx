import React, { useCallback } from 'react';

import { useTranslation } from 'react-i18next';

import { useThemeTurbo } from '@/hooks/theme';
import { Button } from '@/components2024/Button';
import { createGetStylesTurbo } from '@/utils/styles';
import AutoLockView from '@/components/AutoLockView';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

export const ManageEmodeModal = ({ onClose }: { onClose: () => void }) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  const handlePressManageEMode = useCallback(() => {
    const id = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.MANAGE_EMODE_FULL,
      allowAndroidHarewareBack: true,
      bottomSheetModalProps: {
        rootViewType: 'View',
        enableContentPanningGesture: true,
      },
      onClose: () => {
        removeGlobalBottomSheetModalTurbo(id);
      },
    });
    onClose?.();
  }, [onClose]);

  return (
    <AutoLockView as="View" style={styles.container}>
      <Text style={styles.title}>
        {t('page.Lending.manageEmode.guide.title')}
      </Text>
      <Text style={styles.description}>
        {t('page.Lending.manageEmode.guide.description')}
      </Text>
      <Button
        type="aave"
        containerStyle={styles.button}
        height={BOTTOM_BUTTON_SINGLE_HEIGHT}
        titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
        title={t('page.Lending.manageEmode.guide.buttonTitle')}
        onPress={handlePressManageEMode}
      />
    </AutoLockView>
  );
};
const getStyles = createGetStylesTurbo(ctx => ({
  container: {
    paddingHorizontal: 25,
    height: '100%',
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
  },
  title: {
    color: ctx.colorsTurbo['neutral-title-1'],
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    color: ctx.colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    marginTop: 8,
    paddingHorizontal: 20,
    textAlign: 'center',
  },
  button: {
    position: 'absolute',
    bottom: getBottomButtonBottomOffset(ctx.safeAreaInsets.bottom),
    width: '100%',
  },
}));

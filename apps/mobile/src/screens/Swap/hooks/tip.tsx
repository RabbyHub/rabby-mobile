import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

export const useSwapBottomModalTips = () => {
  const { t } = useTranslation();

  const { styles } = useThemeTurbo({ getStyle });

  const showTips = (tips: React.ReactNode) => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.DESCRIPTION,
      title: tips,
      sections: [],
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        snapPoints: ['30%'],
      },
      nextButtonProps: {
        title: (
          <Text style={styles.closeModalBtnText}>
            {t('page.tokenDetail.excludeBalanceTipsButton')}
          </Text>
        ),
        titleStyle: styles.title,
        onPress: () => {
          removeGlobalBottomSheetModalTurbo(modalId);
        },
      },
    });
  };

  return showTips;
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  title: {
    fontSize: 17,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-body'],
  },
  closeModalBtnText: {
    fontSize: 20,
    color: colorsTurbo['neutral-InvertHighlight'],
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
}));

import React, { useCallback } from 'react';
import RcLpTokenIcon from '@/assets2024/icons/home/RcLpTokenIcon.svg';

import { useThemeTurbo } from '@/hooks/theme';
import { TouchableOpacity } from 'react-native';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';

const LpTokenIcon: React.FC<{ protocolId: string }> = ({ protocolId }) => {
  const { colorsTurbo } = useThemeTurbo();

  const handleOpenLpTokenDetail = useCallback(() => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.LP_TOKEN_DETAIL,
      protocolId,
      onClose: () => {
        removeGlobalBottomSheetModalTurbo(modalId);
      },
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        handleStyle: {
          backgroundColor: colorsTurbo['neutral-bg-1'],
        },
      },
    });
  }, [colorsTurbo, protocolId]);

  return (
    <TouchableOpacity onPress={handleOpenLpTokenDetail}>
      <RcLpTokenIcon
        width={16}
        height={16}
        color={colorsTurbo['neutral-secondary']}
      />
    </TouchableOpacity>
  );
};

export default LpTokenIcon;

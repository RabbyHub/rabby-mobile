import React, { useEffect, useRef } from 'react';

import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { useSheetModals } from '@/hooks/useSheetModal';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

import SelectChainWithSummary, {
  SelectSortedChainProps,
} from './SelectChainWithSummary';
import { ModalLayouts } from '@/constant/layout';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    sheet: {
      backgroundColor: colorsTurbo['neutral-bg-0'],
    },
  };
});

export default function SelectSortedChainModal({
  visible,
  onCancel,
  ...props
}: RNViewProps &
  SelectSortedChainProps & {
    visible?: boolean;
    onCancel?(): void;
  }) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { toggleShowSheetModal } = useSheetModals({
    selectAddress: modalRef,
  });

  useEffect(() => {
    toggleShowSheetModal('selectAddress', visible || 'destroy');
  }, [visible, toggleShowSheetModal]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      index={0}
      snapPoints={[ModalLayouts.defaultHeightPercentText]}
      backgroundStyle={styles.sheet}
      onDismiss={onCancel}
      handleStyle={{
        backgroundColor: colorsTurbo['neutral-bg-0'],
      }}>
      <SelectChainWithSummary
        {...props}
        onClose={() => {
          toggleShowSheetModal('selectAddress', 'destroy');
        }}
      />
    </AppBottomSheetModal>
  );
}

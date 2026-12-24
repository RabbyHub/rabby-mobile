import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import React, { ComponentProps } from 'react';
import { useTheme2024 } from '@/hooks/theme';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { FooterBar } from '../FooterBar/FooterBar';

interface GnosisDrawerProps extends ComponentProps<typeof FooterBar> {
  visible?: boolean;
}

export const GnosisAdminFooterBarPopup = ({
  visible,
  onCancel,
  ...rest
}: GnosisDrawerProps) => {
  const modalRef = React.useRef<AppBottomSheetModal>(null);
  const { colors2024 } = useTheme2024();

  React.useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      onDismiss={() => onCancel?.()}
      enableDynamicSizing
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: 'bg1',
      })}>
      <BottomSheetView>
        <FooterBar onCancel={onCancel} {...rest} topPadding={0} />
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

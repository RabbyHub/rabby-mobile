import { useThemeStyles } from '@/hooks/theme';
import { createGetStyles } from '@/utils/styles';
import { MODAL_GATE_IDS } from '@/utils/modalGate';
import { Pressable, StyleProp, ViewStyle } from 'react-native';
import { TrackedModal } from '@/components/Modal/TrackedModal';

export const SwapModal = ({
  visible,
  onCancel,
  modalStyle,
  overlayStyle,
  children,
  overlayClose,
}: React.PropsWithChildren<{
  visible: boolean;
  onCancel: () => void;
  modalStyle?: StyleProp<ViewStyle>;
  overlayStyle?: StyleProp<ViewStyle>;
  overlayClose?: boolean;
}>) => {
  const { styles } = useThemeStyles(getStyles);
  return (
    <TrackedModal
      modalId={MODAL_GATE_IDS.swapModal}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      visible={visible}
      style={[styles.modal, modalStyle]}>
      <Pressable
        style={[styles.overlay, overlayStyle]}
        onPress={() => (overlayClose ? onCancel() : undefined)}>
        {children}
      </Pressable>
    </TrackedModal>
  );
};

const getStyles = createGetStyles(() => ({
  modal: { maxWidth: 353, width: '100%' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
}));

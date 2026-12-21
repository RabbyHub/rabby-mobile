import React from 'react';
import { TouchableOpacity } from 'react-native-gesture-handler';

import QrcodeSVG from '@/assets2024/icons/common/qrcode-cc.svg';
import { useQrCodeModal } from '@/components2024/QrCodeModal/useQrCodeModal';
import { useTheme2024 } from '@/hooks/theme';

/**
 * Route-level trailing action (P6): the screen no longer installs headerRight
 * from a layout effect.
 */
export function AddressDetailHeaderRight({ address }: { address?: string }) {
  const { colors2024 } = useTheme2024();
  const qrCodeModal = useQrCodeModal();

  return (
    <TouchableOpacity
      hitSlop={10}
      onPress={() => {
        if (address) {
          qrCodeModal.show(address);
        }
      }}>
      <QrcodeSVG width={20} height={20} color={colors2024['neutral-body']} />
    </TouchableOpacity>
  );
}

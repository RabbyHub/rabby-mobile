import { BottomSheetView } from '@gorhom/bottom-sheet';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { SvgProps } from 'react-native-svg';

import LedgerSVG from '@/assets/icons/wallet/ledger.svg';
import OneKeySVG from '@/assets/icons/wallet/onekey.svg';
import TrezorSVG from '@/assets/icons/wallet/trezor.svg';
import { MiniApprovalPopupContainer } from '@/components/Approval/components/Popup/MiniApprovalPopupContainer';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { useSheetModal } from '@/hooks/useSheetModal';
import { createGetStyles2024 } from '@/utils/styles';

const BRAND_ICONS: Partial<Record<KEYRING_TYPE, React.FC<SvgProps>>> = {
  [KEYRING_TYPE.LedgerKeyring]: LedgerSVG,
  [KEYRING_TYPE.TrezorKeyring]: TrezorSVG,
  [KEYRING_TYPE.OneKeyKeyring]: OneKeySVG,
};

interface Props {
  visible: boolean;
  type: KEYRING_TYPE;
  brand?: string;
  reason?: string;
  /** Called once the sheet is gone. Swiping it away counts as a cancel. */
  onClosed: (shouldRetry: boolean) => void;
}

/** Same look as the sheet for a failed signature. */
export const LoadFailedSheet: React.FC<Props> = ({
  visible,
  type,
  brand,
  reason,
  onClosed,
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const { sheetModalRef } = useSheetModal();
  const shouldRetryRef = React.useRef(false);

  React.useEffect(() => {
    if (visible) {
      shouldRetryRef.current = false;
      sheetModalRef.current?.present();
    } else {
      sheetModalRef.current?.dismiss();
    }
  }, [sheetModalRef, visible]);

  // A locked device fails again within milliseconds. Answer only when the sheet
  // is gone, so that the next failure can present it again.
  const close = (shouldRetry: boolean) => {
    shouldRetryRef.current = shouldRetry;
    sheetModalRef.current?.dismiss();
  };

  return (
    <AppBottomSheetModal
      ref={sheetModalRef}
      enableDismissOnClose
      enableDynamicSizing
      stackBehavior="push"
      onDismiss={() => onClosed(shouldRetryRef.current)}
      handleStyle={styles.handle}
      handleIndicatorStyle={styles.handleIndicator}
      backgroundStyle={styles.background}>
      <BottomSheetView style={styles.content}>
        <MiniApprovalPopupContainer
          hdType="wired"
          status="FAILED"
          BrandIcon={BRAND_ICONS[type]}
          content={() => (
            <Text style={styles.title}>
              {t('page.newAddress.hd.loadFailed', { brand })}
            </Text>
          )}
          description={reason}
          onRetry={() => close(true)}
          onCancel={() => close(false)}
        />
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  background: {
    backgroundColor: colors2024['neutral-bg-1'],
  },
  handle: {
    paddingTop: 10,
    backgroundColor: colors2024['neutral-bg-1'],
    height: 36,
  },
  handleIndicator: {
    backgroundColor: colors2024['neutral-line'],
    height: 6,
    width: 50,
  },
  content: {
    paddingBottom: 52,
  },
  title: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
    color: colors2024['neutral-title-1'],
  },
}));

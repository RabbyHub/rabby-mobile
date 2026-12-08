import { createGetStylesTurbo, makeDevOnlyStyle } from '@/utils/styles';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useWindowDimensions } from '@/core/dimensions';
import { useThemeTurbo } from '@/hooks/theme';
import { QRCodeScanner } from '@/components/QRCodeScanner/QRCodeScanner';
import { colord } from 'colord';
import { Code } from 'react-native-vision-camera';
import { launchImageLibrary } from 'react-native-image-picker';
import { useTranslation } from 'react-i18next';
import {
  modalScannerEvents,
  ModalScannerEventType,
  useAccountSelectModalCtx,
} from '../hooks';
import { Button } from '@/components2024/Button';
import { toast } from '@/components2024/Toast';
import RNHelpers from '@/core/native/RNHelpers';
import { touchedFeedback } from '@/utils/touch';
import { resolveGalleryQrCodePayloads } from './scanQrcodeResult';

const CAMERA_SIDE_ALLOWANCE = 70;
// Bound decode memory; QR codes in screenshots and photos stay readable.
const GALLERY_IMAGE_MAX_SIZE = 2048;

export const ScreenPanelScanner = () => {
  // Render-time read so the scanner follows a fold/rotation.
  const { width: windowWidth } = useWindowDimensions();
  const cameraWidth = Math.max(0, windowWidth - CAMERA_SIDE_ALLOWANCE);
  const { nextScanFor, fnNavTo } = useAccountSelectModalCtx();
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const [isPickingImage, setIsPickingImage] = useState(false);
  const isPickingImageRef = useRef(false);
  // Results of an outdated pick (panel left, sheet closed, app locked) are dropped.
  const pickRequestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      pickRequestIdRef.current += 1;
    };
  }, []);

  const handleCodeScanned = React.useCallback(
    (data: Code[]) => {
      if (isPickingImageRef.current) {
        return;
      }
      fnNavTo(nextScanFor || 'default', {
        inputValue: data[0]?.value,
      });
    },
    [fnNavTo, nextScanFor],
  );

  const handlePickFromGallery = useCallback(async () => {
    if (isPickingImageRef.current) {
      return;
    }
    touchedFeedback();
    const requestId = ++pickRequestIdRef.current;
    isPickingImageRef.current = true;
    setIsPickingImage(true);

    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        includeBase64: false,
        maxWidth: GALLERY_IMAGE_MAX_SIZE,
        maxHeight: GALLERY_IMAGE_MAX_SIZE,
      });
      const imageUri = result.assets?.find(asset => !!asset.uri)?.uri;

      let payloads: string[] | null = null;
      if (imageUri) {
        try {
          // Always decode with deletion so the picked copy never stays in cache.
          payloads = await RNHelpers.decodeQRCodeFromImageFile(imageUri, true);
        } catch {
          payloads = null;
        }
      }

      if (requestId !== pickRequestIdRef.current || result.didCancel) {
        return;
      }
      if (result.errorCode || !payloads) {
        if (result.errorCode) {
          console.error(
            '[ScanQrcode] launchImageLibrary error',
            result.errorCode,
          );
        }
        toast.error(
          t('page.selectAccountSheetModal.scanQrcode.readImageFailed'),
        );
        return;
      }

      const resolved = resolveGalleryQrCodePayloads(payloads);
      switch (resolved.status) {
        case 'success':
          fnNavTo(nextScanFor || 'default', { inputValue: resolved.value });
          break;
        case 'not-found':
          toast.error(t('page.selectAccountSheetModal.scanQrcode.noQrCode'));
          break;
        case 'multiple':
          toast.error(
            t('page.selectAccountSheetModal.scanQrcode.multipleQrCodes'),
          );
          break;
        case 'invalid':
          toast.error(
            t('page.selectAccountSheetModal.scanQrcode.invalidAddress'),
          );
          break;
      }
    } catch {
      console.error('[ScanQrcode] pick image from gallery failed');
      if (requestId === pickRequestIdRef.current) {
        toast.error(
          t('page.selectAccountSheetModal.scanQrcode.readImageFailed'),
        );
      }
    } finally {
      if (requestId === pickRequestIdRef.current) {
        isPickingImageRef.current = false;
        setIsPickingImage(false);
      }
    }
  }, [fnNavTo, nextScanFor, t]);

  return (
    <View style={styles.main}>
      <View style={styles.wrapper}>
        <QRCodeScanner
          containerStyle={[
            styles.containerStyle,
            { width: cameraWidth, height: cameraWidth },
          ]}
          onCodeScanned={handleCodeScanned}
          size={cameraWidth}
          active={!isPickingImage}
          permissionTipStyle={styles.permissionTip}
        />
        <Button
          type="plain"
          height={48}
          containerStyle={styles.galleryButtonContainer}
          title={t('page.selectAccountSheetModal.scanQrcode.chooseFromGallery')}
          disabled={isPickingImage}
          onPress={handlePickFromGallery}
        />
      </View>
    </View>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  main: {
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
    // backgroundColor: ctx.colorsTurbo['black'],
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    // ...makeDevOnlyStyle({
    //   backgroundColor: 'white',
    // })
  },
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  containerStyle: {
    borderColor: colord(ctx.colorsTurbo['neutral-line']).alpha(0.5).toHex(),
  },
  permissionTip: {
    color: ctx.colorsTurbo['neutral-body'],
  },
  galleryButtonContainer: {
    width: '100%',
    marginTop: 60,
  },
}));

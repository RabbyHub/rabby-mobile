import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useWindowDimensions } from '@/core/dimensions';
import { useTranslation } from 'react-i18next';
import { FooterButtonScreenContainer } from '@/components/ScreenContainer/FooterButtonScreenContainer';
import { useNavigation, useRoute } from '@react-navigation/native';
import { GetNestedScreenRouteProp } from '@/navigation-type';
import { RcIconInfo2CC } from '@/assets/icons/common';
import QRCode from 'react-native-qrcode-svg';
import { RootNames } from '@/constant/layout';
import { CopyAddressIcon } from '@/components/AddressViewer/CopyAddress';
import { MaskContainer } from './components/MaskContainer';
import { toast } from '@/components2024/Toast';
import i18next from 'i18next';
import { Text } from '@/components/Typography';
import * as SecretVault from '@/core/utils/secretVault';
import type { AppColorsVariants } from '@/utils/styles';

const QR_CODE_SIDE_ALLOWANCE = 130;

const getStyles = (colors: AppColorsVariants, qrCodeWidth: number) =>
  StyleSheet.create({
    alert: {
      padding: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors['red-default'],
      backgroundColor: colors['red-light'],
      gap: 6,
      borderRadius: 8,
      borderCurve: 'continuous',
      flexDirection: 'row',
    },
    alertText: {
      color: colors['red-default'],
      fontSize: 14,
      flex: 1,
    },
    qrCodeContainer: {
      backgroundColor: colors['neutral-bg1'],
      borderRadius: 12,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: colors['neutral-line'],
      width: qrCodeWidth + 20,
      height: qrCodeWidth + 20,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      overflow: 'hidden',
    },
    main: {
      gap: 40,
      flex: 1,
      alignItems: 'center',
    },
    privateKeyContainer: {
      backgroundColor: colors['neutral-card-1'],
      borderRadius: 8,
      borderCurve: 'continuous',
      padding: 12,
      height: 100,
      width: '100%',
      position: 'relative',
      overflow: 'hidden',
    },
    privateKeyContainerText: {
      color: colors['neutral-title-1'],
      fontSize: 15,
      lineHeight: 20,
    },
    copyButton: {
      position: 'absolute',
      right: 6,
      bottom: 6,
    },
  });

const FAKE_QRCODE_INPUT =
  '0x' +
  Array(64)
    .fill(undefined)
    .map(() => Math.floor(Math.random() * 10))
    .join('');
export const BackupPrivateKeyScreen = () => {
  const { colors2024, classicalColors: colors } = useTheme2024();
  const { width: windowWidth } = useWindowDimensions();
  const qrCodeWidth = Math.max(0, windowWidth - QR_CODE_SIDE_ALLOWANCE);
  const styles = React.useMemo(
    () => getStyles(colors, qrCodeWidth),
    [colors, qrCodeWidth],
  );
  const { t } = useTranslation();
  const nav = useNavigation();
  const route =
    useRoute<
      GetNestedScreenRouteProp<'AddressNavigatorParamList', 'BackupPrivateKey'>
    >();
  const { privateKeyVaultId } = route.params || {};

  const [data, setData] = React.useState<string>();
  const privateKeyFetchedRef = React.useRef(false);
  React.useEffect(() => {
    if (privateKeyFetchedRef.current) {
      return;
    }
    privateKeyFetchedRef.current = true;
    const privateKey = privateKeyVaultId
      ? SecretVault.retrieve(privateKeyVaultId)
      : null;
    if (!privateKey) {
      toast.show('Backup session expired. Please try again.');
      nav.goBack();
      return;
    }
    setData(privateKey);
  }, [privateKeyVaultId, nav]);

  const handleDone = React.useCallback(() => {
    nav.goBack();
  }, [nav]);

  const [maskQrcodeVisible, setMaskQrcodeVisible] = React.useState(true);
  const [maskTextVisible, setMaskTextVisible] = React.useState(true);

  const qrcodeData =
    React.useMemo(() => {
      return !maskQrcodeVisible ? data : FAKE_QRCODE_INPUT;
    }, [maskQrcodeVisible, data]) || '';

  return (
    <FooterButtonScreenContainer
      buttonText={t('global.Done')}
      onPressButton={handleDone}>
      <View style={styles.main}>
        <View style={styles.alert}>
          <RcIconInfo2CC color={colors['red-default']} />
          <Text style={styles.alertText}>
            {t('page.backupPrivateKey.alert')}
          </Text>
        </View>

        <View style={styles.qrCodeContainer}>
          <MaskContainer
            masked={maskQrcodeVisible}
            onPress={v => setMaskQrcodeVisible(v)}
            textSize={17}
            logoSize={52}
            textGap={16}
            flexDirection="column"
            text={t('page.backupPrivateKey.clickToShowQr')}
          />
          {!!qrcodeData && <QRCode size={qrCodeWidth} value={qrcodeData} />}
        </View>
        <View style={styles.privateKeyContainer}>
          <MaskContainer
            masked={maskTextVisible}
            isLight
            text={t('page.backupPrivateKey.clickToShow')}
            onPress={v => setMaskTextVisible(v)}
          />
          {!maskTextVisible && (
            <>
              <Text style={styles.privateKeyContainerText}>{data}</Text>
              <CopyAddressIcon
                sensitive
                style={styles.copyButton}
                address={data}
                onToastSuccess={() => {
                  toast.success(i18next.t('global.copied'));
                }}
              />
            </>
          )}
        </View>
      </View>
    </FooterButtonScreenContainer>
  );
};

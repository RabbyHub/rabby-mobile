import React from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import ThemeIcon from '../ThemeMode/ThemeIcon';
import TouchableView from '../Touchable/TouchableView';
import {
  useBiometricsComputed,
  useVerifyByBiometrics,
} from '@/hooks/biometrics';
import { RcIconCloseCC } from '@/assets/icons/common';
import { Text } from '@/components/Typography';
import { MODAL_GATE_IDS } from '@/utils/modalGate';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import { BiometricsIcon } from './BiometricsIcon';

/**
 * @description stub component for biometrics process
 */
export default function BiometricsStubModal() {
  const {
    styles,
    colors2024,
    classicalColors: colors,
  } = useTheme2024({ getStyle: getStyles });

  const { t } = useTranslation();
  const bioComputed = useBiometricsComputed();

  const {
    isProcessBiometrics,
    shouldShowStubModal,
    verifyByBiometrics,
    abortBiometricsVerification,
  } = useVerifyByBiometrics();

  return (
    <TrackedModal
      modalId={MODAL_GATE_IDS.biometricsStub}
      visible={shouldShowStubModal}
      transparent
      animationType="fade"
      onRequestClose={abortBiometricsVerification}>
      <TouchableOpacity
        style={styles.overlay}
        onPress={() => {
          abortBiometricsVerification();
        }}>
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modal}
          onPress={evt => {
            evt.stopPropagation();
          }}>
          <View style={styles.container}>
            <View style={styles.titleSection}>
              <Text style={styles.title}>
                {bioComputed.isUsingDevicePasscode
                  ? t('native.authentication.auth_prompt_title')
                  : t('component.AuthenticationModals.processBiometrics.title')}
              </Text>
              <TouchableView
                onPress={abortBiometricsVerification}
                style={styles.closeIconWrapper}>
                <ThemeIcon
                  src={RcIconCloseCC}
                  width={SIZES.closeIconSpace}
                  height={SIZES.closeIconSpace}
                  color={colors2024['neutral-foot']}
                />
              </TouchableView>
            </View>
            <View style={styles.body}>
              <TouchableView
                style={{
                  width: SIZES.thumbnailSize,
                  height: SIZES.thumbnailSize,
                }}
                onPress={evt => {
                  evt.stopPropagation();
                  verifyByBiometrics();
                }}>
                {(!isProcessBiometrics && (
                  <BiometricsIcon size={SIZES.thumbnailSize} />
                )) ||
                  null}
              </TouchableView>
              <Text style={styles.bodyDesc}>
                {bioComputed.isUsingDevicePasscode
                  ? t('native.authentication.auth_prompt_desc')
                  : t('component.AuthenticationModals.processBiometrics.desc')}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </TrackedModal>
  );
}

const SIZES = {
  containerPaddingVertical: 8,
  closeIconSpace: 20,
  thumbnailSize: 40,
};
const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    // centeredView: {
    //   flex: 1,
    //   justifyContent: 'center',
    //   alignItems: 'center',
    //   marginTop: 22,
    // },
    overlay: {
      width: '100%',
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      height: '100%',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modal: {
      maxWidth: 360,
      width: '100%',
      position: 'relative',
    },
    container: {
      maxWidth: 360,
      minHeight: 200,
      height: 240,
      marginHorizontal: 20,
      backgroundColor: colors['neutral-bg1'],
      paddingVertical: SIZES.containerPaddingVertical,
      borderRadius: 16,
      borderCurve: 'continuous',
      flexDirection: 'column',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    titleSection: {
      flexShrink: 0,
      height: 32,
      position: 'relative',
      // ...makeDebugBorder(),
      width: '100%',
      justifyContent: 'flex-end',
    },
    closeIconWrapper: {
      height: SIZES.closeIconSpace + SIZES.containerPaddingVertical * 2,
      width: SIZES.closeIconSpace + SIZES.containerPaddingVertical * 2,
      position: 'absolute',
      right: 0,
      top: -SIZES.containerPaddingVertical,
      paddingTop: SIZES.containerPaddingVertical,
      // ...makeDebugBorder(),
      justifyContent: 'flex-end',
      alignItems: 'flex-start',
    },
    title: {
      fontSize: 18,
      color: colors2024['neutral-title-1'],
      fontWeight: '500',
      textAlign: 'center',
    },
    body: {
      flexShrink: 1,
      paddingHorizontal: 20,
      height: '100%',
      justifyContent: 'center',
      alignItems: 'center',
    },
    bodyDesc: {
      marginTop: 24,
      fontSize: 16,
      color: colors2024['neutral-body'],
      textAlign: 'center',
    },
  }),
);

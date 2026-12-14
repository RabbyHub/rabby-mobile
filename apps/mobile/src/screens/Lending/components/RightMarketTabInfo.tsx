import React, { useCallback } from 'react';

import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import MaskedView from '@react-native-masked-view/masked-view';
import LightingIcon from '@/assets2024/icons/lending/lighting.svg';
import SettingIconCC from '@/assets2024/icons/lending/setting.svg';
import LightingIconCC from '@/assets2024/icons/lending/lighting-cc.svg';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';

import IsolatedTag from './IsolatedTag';
import { useMode } from '../hooks/useMode';
import { Text } from '@/components/Typography';

const EnabledEmodeInfo = ({
  title,
  onPress,
}: {
  title: string;
  onPress: () => void;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  return (
    <Pressable style={styles.border} onPress={onPress}>
      <LinearGradient
        pointerEvents="none"
        colors={['#2FE0FF', '#D06BFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.borderGradient}
      />
      <View style={[styles.inner, styles.enabledInner]}>
        <LightingIcon width={18} height={18} />
        {Platform.OS === 'android' ? (
          // MaskedView under Fabric leaves the mask text rendered as a black
          // rectangle on Android. Use the badge's accent color directly so the
          // label stays legible and clips inside the gradient border (1042).
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.text, styles.androidText]}>
            {title}
          </Text>
        ) : (
          <MaskedView
            maskElement={
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.text}>
                {title}
              </Text>
            }>
            <LinearGradient
              colors={['#2FE0FF', '#D06BFF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.text, styles.opacity0]}>
                {title}
              </Text>
            </LinearGradient>
          </MaskedView>
        )}
        <SettingIconCC
          width={18}
          height={18}
          color={colorsTurbo['neutral-foot']}
        />
      </View>
    </Pressable>
  );
};

const DisabledEmodeInfo = ({ onPress }: { onPress: () => void }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  return (
    <Pressable style={[styles.inner, styles.disabledInner]} onPress={onPress}>
      <LightingIconCC
        width={18}
        height={18}
        color={colorsTurbo['neutral-secondary']}
      />
      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.disabledText}>
        {t('page.Lending.disabled')}
      </Text>
      <SettingIconCC
        width={18}
        height={18}
        color={colorsTurbo['neutral-foot']}
      />
    </Pressable>
  );
};

const RightMarketTabInfo = () => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const { isInIsolationMode, currentEmode, emodeEnabled, eModes } = useMode();

  const handlePressEnabledEmode = useCallback(() => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: emodeEnabled
        ? MODAL_NAMES.DISABLE_EMODE_OVERVIEW
        : MODAL_NAMES.MANAGE_EMODE,
      allowAndroidHarewareBack: true,
      onClose: () => {
        removeGlobalBottomSheetModalTurbo(modalId);
      },
    });
  }, [emodeEnabled]);

  if (isInIsolationMode) {
    return (
      <View style={[styles.container, styles.endFlow]}>
        <Text style={styles.emodeLabel} />
        <IsolatedTag isGlobal />
      </View>
    );
  }
  if (emodeEnabled) {
    return (
      <View style={styles.container}>
        <View style={styles.emodeContainer}>
          <Text style={styles.emodeLabel}>
            {t('page.Lending.manageEmode.emode')}
          </Text>
          <EnabledEmodeInfo
            title={currentEmode?.label || ''}
            onPress={handlePressEnabledEmode}
          />
        </View>
      </View>
    );
  }
  if (Object.keys(eModes).length === 1 && eModes[0]?.assets?.length === 0) {
    return null;
  }
  return (
    <View style={styles.container}>
      <View style={styles.emodeContainer}>
        <Text style={styles.emodeLabel}>
          {t('page.Lending.manageEmode.emode')}
        </Text>
        <DisabledEmodeInfo onPress={handlePressEnabledEmode} />
      </View>
    </View>
  );
};

export default RightMarketTabInfo;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flex: 0,
    justifyContent: 'space-between',
  },
  endFlow: {
    justifyContent: 'flex-end',
    flexDirection: 'row',
  },
  emodeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
    gap: 4,
  },
  emodeLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  border: {
    padding: 1,
    borderRadius: 6,
    borderCurve: 'continuous',
    height: 32,
    overflow: 'hidden',
  },
  borderGradient: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  inner: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 6,
    borderCurve: 'continuous',
    paddingHorizontal: 6,
    justifyContent: 'center',
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
  },
  disabledInner: {
    backgroundColor: colorsTurbo['neutral-line'],
  },
  enabledInner: {
    borderRadius: 5,
    borderCurve: 'continuous',
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    maxWidth: 100,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: 'black',
  },
  androidText: {
    color: '#8A6BFF',
    flexShrink: 1,
  },
  disabledText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    maxWidth: 100,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  opacity0: {
    opacity: 0,
  },
}));

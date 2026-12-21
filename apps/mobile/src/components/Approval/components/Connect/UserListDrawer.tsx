import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Radio } from '@/components/Radio';

import { useTheme2024 } from '@/hooks/theme';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { DappIcon } from '@/screens/Dapps/components/DappIcon';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    mainView: {
      paddingHorizontal: 20,
      backgroundColor: colors['neutral-bg-1'],
      height: '100%',
    },
    title: {
      fontFamily: 'SF Pro Rounded',
      color: colors['neutral-title-1'],
      fontWeight: '700',
      fontSize: 15,
      marginBottom: 20,
      marginTop: 4,
      lineHeight: 18,
    },
    origin: {
      display: 'flex',
      marginBottom: 30,

      flexDirection: 'row',
      alignItems: 'center',
    },
    logo: {
      width: 24,
      height: 24,
      marginRight: 8,
      borderRadius: 4,
      borderCurve: 'continuous',
    },
    text: {
      flex: 1,
      overflow: 'hidden',
      fontWeight: '500',
      fontSize: 22,
      lineHeight: 26,
      color: colors['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    footer: {
      backgroundColor: colors['neutral-card-2'],
      borderRadius: 6,
      borderCurve: 'continuous',
    },
    footerItem: {
      flexDirection: 'row',
      position: 'relative',
    },
    radioText: {
      fontFamily: 'SF Pro Rounded',
      flex: 1,
      fontWeight: '500',
      fontSize: 15,
      lineHeight: 15,
      marginLeft: 0,
    },
    radioContainer: {
      flex: 1,
      backgroundColor: 'transparent',
      borderBottomColor: colors['neutral-line'],
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 0,
      margin: 0,
    },
    radioContainerLast: {
      borderBottomWidth: 0,
    },
    radioIcon: {
      width: 20,
      height: 20,
    },
  });

interface Props {
  origin: string;
  logo: string;
  onWhitelist: boolean;
  onBlacklist: boolean;
  visible: boolean;
  onClose(): void;
  onChange({
    onWhitelist,
    onBlacklist,
  }: {
    onWhitelist: boolean;
    onBlacklist: boolean;
  }): void;
}

const UserListDrawer = ({
  origin,
  logo,
  onWhitelist,
  onBlacklist,
  onChange,
  visible,
  onClose,
}: Props) => {
  const { t } = useTranslation();
  const modalRef = React.useRef<AppBottomSheetModal>(null);
  const { classicalColors: colors, colors2024 } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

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
      onDismiss={onClose}
      snapPoints={[320]}
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: 'bg1',
      })}>
      <BottomSheetView style={styles.mainView}>
        <Text style={styles.title}>
          {t('page.connect.manageWhiteBlackList')}
        </Text>
        <View>
          <View style={styles.origin}>
            <DappIcon
              origin={origin}
              source={{ uri: logo }}
              style={styles.logo}
            />
            <Text style={styles.text} numberOfLines={1}>
              {origin}
            </Text>
          </View>
        </View>
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.footerItem}
            onPress={() =>
              onChange({ onBlacklist: false, onWhitelist: false })
            }>
            <Radio
              textStyle={StyleSheet.flatten([
                styles.radioText,
                {
                  color: colors['neutral-title-1'],
                },
              ])}
              containerStyle={styles.radioContainer}
              right
              iconRight
              iconStyle={styles.radioIcon}
              title={t('page.connect.noMark')}
              checked={!onWhitelist && !onBlacklist}
              onPress={() =>
                onChange({ onBlacklist: false, onWhitelist: false })
              }
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.footerItem}
            onPress={() => onChange({ onBlacklist: false, onWhitelist: true })}>
            <Radio
              textStyle={StyleSheet.flatten([
                styles.radioText,
                {
                  color: colors['green-default'],
                },
              ])}
              right
              iconRight
              containerStyle={styles.radioContainer}
              iconStyle={styles.radioIcon}
              title={t('page.connect.trusted')}
              checked={onWhitelist}
              onPress={() =>
                onChange({ onBlacklist: false, onWhitelist: true })
              }
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={StyleSheet.flatten([
              styles.footerItem,
              {
                borderBottomWidth: 0,
              },
            ])}
            onPress={() => onChange({ onBlacklist: true, onWhitelist: false })}>
            <Radio
              textStyle={StyleSheet.flatten([
                styles.radioText,
                {
                  color: colors['red-default'],
                },
              ])}
              containerStyle={StyleSheet.flatten([
                styles.radioContainer,
                styles.radioContainerLast,
              ])}
              right
              iconRight
              iconStyle={styles.radioIcon}
              title={t('page.connect.blocked')}
              checked={onBlacklist}
              onPress={() =>
                onChange({ onBlacklist: true, onWhitelist: false })
              }
            />
          </TouchableOpacity>
        </View>
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

export default UserListDrawer;

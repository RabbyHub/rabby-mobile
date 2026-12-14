import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppBottomSheetModalTitle } from '../customized/BottomSheet';
import { Text } from '../Text';
import { useThemeTurbo } from '@/hooks/theme';
import { SvgProps } from 'react-native-svg';
import { createGetStylesTurbo } from '@/utils/styles';
import { Button } from '@/components2024/Button';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  root: {
    height: '100%',
    position: 'relative',
  },
  main: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  text: {
    fontSize: 17,
    color: colorsTurbo['neutral-secondary'],
    lineHeight: 22,
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
  },
  list: {
    marginBottom: 24,
  },
  logo: {
    marginTop: 40,
  },
  titleText: {
    fontSize: 20,
    color: colorsTurbo['neutral-title-1'],
    lineHeight: 24,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
  footerButton: {
    marginBottom: 56,
    paddingHorizontal: 20,
  },
}));

type Props = {
  onNext: () => void;
  titleText: string;
  descriptionText: string;
  DeviceLogo: React.FC<SvgProps>;
};

export const CommonBluetoothPermissionScreen: React.FC<Props> = ({
  titleText,
  descriptionText,
  onNext,
  DeviceLogo,
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.root}>
      <AppBottomSheetModalTitle title={titleText} style={styles.titleText} />
      <View style={styles.main}>
        <Text style={styles.text}>{descriptionText}</Text>
        <DeviceLogo style={styles.logo} />
      </View>
      <Button
        style={styles.footerButton}
        type="primary"
        onPress={onNext}
        title={t('global.next')}
      />
    </View>
  );
};

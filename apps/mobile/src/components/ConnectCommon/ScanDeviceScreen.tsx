import React from 'react';
import { View } from 'react-native';
import { AppBottomSheetModalTitle } from '../customized/BottomSheet';
import { Text } from '../Text';
import { useThemeTurbo } from '@/hooks/theme';
import { SvgProps } from 'react-native-svg';
import AutoLockView from '../AutoLockView';
import { MaterialIndicator } from 'react-native-indicators';
import { createGetStylesTurbo } from '@/utils/styles';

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
  },
  imageWrapper: {
    marginTop: 40,
    position: 'relative',
  },
  progress: {
    position: 'absolute',
    top: -15,
    left: -15,
  },
  titleText: {
    fontSize: 20,
    color: colorsTurbo['neutral-title-1'],
    lineHeight: 24,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
}));

type Props = {
  titleText: string;
  descriptionText: string;
  DeviceLogo: React.FC<SvgProps>;
};

export const CommonScanDeviceScreen: React.FC<Props> = ({
  titleText,
  descriptionText,
  DeviceLogo,
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <AutoLockView style={styles.root}>
      <AppBottomSheetModalTitle title={titleText} style={styles.titleText} />
      <View style={styles.main}>
        <Text style={styles.text}>{descriptionText}</Text>
        <View style={styles.imageWrapper}>
          <DeviceLogo />
          <View style={styles.progress}>
            <MaterialIndicator
              color={colorsTurbo['blue-default']}
              size={240}
              trackWidth={2.5}
            />
          </View>
        </View>
      </View>
    </AutoLockView>
  );
};

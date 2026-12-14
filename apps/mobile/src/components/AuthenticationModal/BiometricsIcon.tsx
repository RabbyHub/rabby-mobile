import { useMemo } from 'react';
import { SvgProps } from 'react-native-svg';

import RcIconKeychainFaceIdCC from '@/assets2024/icons/common/fack_id.svg';
import RcIconKeychainFingerprintCC from '@/assets2024/icons/common/fingerprint.svg';
import RcIconLockCC from '@/assets2024/icons/common/lock-cc.svg';
import { ColorOrVariant, pickColorVariants } from '@/core/theme';
import { useBiometricsComputed } from '@/hooks/biometrics';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { IS_IOS } from '@/core/native/utils';
import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { StyleSheet } from 'react-native';

const DEFT_COLOR = 'neutral-body';

export const RcIconFaceId = makeThemeIconFromCC(
  RcIconKeychainFaceIdCC,
  'neutral-body',
);

export const RcIconFingerprint = makeThemeIconFromCC(
  RcIconKeychainFingerprintCC,
  'neutral-body',
);

export function getBiometricsIcon(isFaceID: boolean = IS_IOS) {
  return isFaceID ? RcIconFaceId : RcIconFingerprint;
}

type Props = {
  color?: ColorOrVariant;
  faceIdColor?: ColorOrVariant;
  fingerprintColor?: ColorOrVariant;
  size?: number;
} & Omit<SvgProps, 'color'>;

export function BiometricsIcon({
  color = DEFT_COLOR,
  faceIdColor = color,
  fingerprintColor = color,
  size = 20,
  ...svgProps
}: Props) {
  const { isLight } = useTheme2024({ getStyle: getStyles });
  const bioComputed = useBiometricsComputed();

  const { IconComp, svgColor } = useMemo(() => {
    return {
      IconComp: bioComputed?.isUsingDevicePasscode
        ? RcIconLockCC
        : bioComputed?.isFaceID
        ? RcIconKeychainFaceIdCC
        : RcIconKeychainFingerprintCC,
      svgColor: pickColorVariants(
        (bioComputed?.isFaceID && !bioComputed?.isUsingDevicePasscode
          ? faceIdColor
          : fingerprintColor) || color,
        isLight,
      ),
    };
  }, [bioComputed, isLight, color, faceIdColor, fingerprintColor]);

  return (
    <IconComp
      color={svgColor}
      {...svgProps}
      style={StyleSheet.flatten([
        !size ? {} : { width: size, height: size },
        svgProps.style,
      ])}
    />
  );
}

const getStyles = createGetStyles2024(() => ({}));

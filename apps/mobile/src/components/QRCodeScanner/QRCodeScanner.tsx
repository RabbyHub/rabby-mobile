import { useTheme2024 } from '@/hooks/theme';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Linking,
  StyleProp,
  StyleSheet,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useWindowDimensions } from '@/core/dimensions';
import {
  CameraRuntimeError,
  Code,
  Camera as VisionCamera,
  useCameraDevice,
  useCameraPermission,
  useCodeScanner,
} from 'react-native-vision-camera';
import { Text } from '../Text';
import { useAppState } from '@react-native-community/hooks';

import ScanLineImage from '@/assets2024/images/scan.png';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { AppColorsVariants } from '@/utils/styles';

/** Side margin the scanner keeps on a plain phone window. */
const SCANNER_SIDE_ALLOWANCE = 70;
/**
 * Cap for the square, so a wide window (the Duo inner screen) does not balloon
 * the scanner past a phone-sized view.
 */
const SCANNER_SQUARE_MAX_SIZE = 330;

/** Square scanner size for a window width: phone-like, capped on wide windows. */
export function resolveScannerSquareSize(windowWidth: number) {
  return Math.min(
    Math.max(0, windowWidth - SCANNER_SIDE_ALLOWANCE),
    SCANNER_SQUARE_MAX_SIZE,
  );
}

interface CameraViewProps {
  onCodeScanned?: (code: Code[]) => void;
  containerStyle?: StyleProp<ViewStyle>;
  /** Style for the clipped preview layer, e.g. to change its corner radius. */
  cameraWrapStyle?: StyleProp<ViewStyle>;
  size?: number;
  showScanLine?: boolean;
  /** Pauses the camera without unmounting it, e.g. while a photo is picked. */
  active?: boolean;
}

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    container: {
      borderWidth: 1,
      borderColor: colors['neutral-line'],
      backgroundColor: colors['neutral-black'],
      width: 200,
      height: 200,
      borderRadius: 8,
      borderCurve: 'continuous',
      padding: 15,
    },
    camera: {
      width: '100%',
      height: '100%',
      backgroundColor: colors['neutral-black'],
    },
    cameraWrap: {
      position: 'relative',
      borderRadius: 8,
      borderCurve: 'continuous',
      backgroundColor: colors['neutral-black'],
      overflow: 'hidden',
      filter: 'blur(4px)',
    },
  });

export const CameraView = ({
  onCodeScanned,
  containerStyle,
  cameraWrapStyle,
  size: sizeProp,
  showScanLine,
  active = true,
}: CameraViewProps) => {
  const { classicalColors: colors } = useTheme2024();
  const { width: windowWidth } = useWindowDimensions();
  const size = sizeProp ?? resolveScannerSquareSize(windowWidth);
  const [initialized, setInitialized] = useState(false);
  const cameraRef = React.useRef(null);
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  const device = useCameraDevice('back');

  const codeScanner = useCodeScanner({
    codeTypes: ['qr'],
    onCodeScanned: codes => {
      onCodeScanned?.(codes);
    },
  });
  const onError = useCallback((error: CameraRuntimeError) => {
    console.error(error);
  }, []);

  const appState = useAppState();

  const isActive = appState === 'active';

  const topValue = useSharedValue(-44);

  const scanLineStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    width: '100%',
    height: 30,
    left: 0,
    top: 0,
    opacity: interpolate(
      topValue.value,
      [-44, 0, size - 44, size],
      [0, 1, 1, 0],
    ),
    transform: [
      {
        translateY: topValue.value,
      },
      {
        translateX: 0,
      },
    ],
    justifyContent: 'center',
    alignItems: 'center',
  }));

  useEffect(() => {
    if (showScanLine) {
      topValue.value = withRepeat(
        withTiming(size, {
          duration: 2000,
        }),
        -1,
        false,
      );
    }
  }, [size, topValue, showScanLine]);

  useEffect(() => {
    setTimeout(() => {
      setInitialized(true);
    }, 500);
  }, []);

  if (device == null) {
    return (
      <View style={StyleSheet.flatten([styles.container, containerStyle])}>
        <Text>No Camera Device</Text>
      </View>
    );
  }

  return (
    <View style={StyleSheet.flatten([styles.container, containerStyle])}>
      <View style={[styles.cameraWrap, cameraWrapStyle]}>
        {device != null && (
          <VisionCamera
            ref={cameraRef}
            photo={false}
            video={false}
            audio={false}
            device={device}
            isActive={initialized && isActive && active}
            style={styles.camera}
            onError={onError}
            codeScanner={codeScanner}
          />
        )}
        {showScanLine ? (
          <Animated.View style={scanLineStyle}>
            <Image
              source={ScanLineImage}
              style={{
                width: '100%',
                height: 62,
              }}
            />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
};
export interface QRCodeScannerProps extends CameraViewProps {
  permissionTipStyle?: StyleProp<TextStyle>;
}

export const QRCodeScanner = ({
  permissionTipStyle,
  ...props
}: QRCodeScannerProps) => {
  const { hasPermission, requestPermission } = useCameraPermission();
  const appState = useAppState();
  const { classicalColors: colors } = useTheme2024();

  React.useEffect(() => {
    if (!hasPermission && appState === 'active') {
      requestPermission();
    }
  }, [hasPermission, requestPermission, appState]);

  if (!hasPermission) {
    return (
      <Text
        style={[
          {
            maxWidth: 300,
            color: '#FFFFFF',
          },
          permissionTipStyle,
        ]}>
        Camera permission is not granted. You can grant it on
        <Text
          onPress={() => Linking.openSettings()}
          style={[{ color: '#FFFFFF' }, permissionTipStyle]}>
          {' '}
          Settings
        </Text>
      </Text>
    );
  }
  return <CameraView {...props} />;
};

import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { AppColorsTurboVariants, ThemeColorsTurbo } from '@/constant/theme';
import type {
  BottomSheetBackgroundProps,
  BottomSheetModalProps,
} from '@gorhom/bottom-sheet';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { BackgroundComponent } from './BackgroundComponent';
import { CreateParams, MODAL_NAMES } from './types';

export function makeBottomSheetProps({
  colors,
  createParams,
  linearGradientType: _linearGradientType,
}: {
  createParams?: Partial<CreateParams>;
  linearGradientType?: (CreateParams['bottomSheetModalProps'] &
    object)['linearGradientType'];
  colors: AppColorsTurboVariants;
}): Partial<React.ComponentProps<typeof AppBottomSheetModal>> {
  const inputProps = createParams?.bottomSheetModalProps;
  const linearGradientType =
    _linearGradientType ??
    createParams?.bottomSheetModalProps?.linearGradientType;

  const { handleBgColor } = (() => {
    switch (createParams?.name) {
      case MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY:
      case MODAL_NAMES.IMPORT_MORE_ADDRESS: {
        return {
          // neutral-bg-0 only for light theme
          handleBgColor: colors['neutral-bg-0'] || colors['neutral-bg-1'],
        };
      }
      default: {
        return {
          handleBgColor:
            linearGradientType === 'linear' || !linearGradientType
              ? colors['neutral-bg-1']
              : linearGradientType === 'bg1'
              ? colors['neutral-bg-1']
              : linearGradientType === 'bg0'
              ? colors['neutral-bg-0']
              : colors['neutral-bg-2'],
        };
      }
    }
  })();

  const baseProps: Partial<React.ComponentProps<typeof AppBottomSheetModal>> = {
    style: StyleSheet.flatten([
      {
        overflow: 'hidden',
        borderRadius: 32,
        borderCurve: 'continuous',
      },
      inputProps?.style,
    ]),
    handleStyle: StyleSheet.flatten([
      {
        backgroundColor: handleBgColor,
        paddingTop: 10,
        height: 36,
      },
      inputProps?.handleStyle,
    ]),
    handleIndicatorStyle: StyleSheet.flatten([
      {
        backgroundColor: colors['neutral-line'],
        height: 6,
        width: 50,
      },
      inputProps?.handleIndicatorStyle,
    ]),
    ...(inputProps?.backdropComponent === undefined && {
      backgroundComponent: props => (
        <BackgroundComponent {...props} type={linearGradientType} />
      ),
    }),
  };

  switch (createParams?.name) {
    case MODAL_NAMES.REMOVE_TOKEN_CONFIRM:
      return { ...baseProps, ...getRemoveTokenConfirmModalProps(colors) };
    case MODAL_NAMES.TIP_PRIVACY_POLICY:
    case MODAL_NAMES.TIP_TERM_OF_USE:
      return { ...baseProps, ...getLightDocumentModalProps(baseProps) };
    default:
      return baseProps;
  }
}

const LIGHT_DOCUMENT_BG = ThemeColorsTurbo.light['neutral-bg-1'];

const LightDocumentBackground: React.FC<BottomSheetBackgroundProps> = ({
  style,
  pointerEvents,
}) => (
  <View
    style={[style, { backgroundColor: LIGHT_DOCUMENT_BG }]}
    pointerEvents={pointerEvents}
  />
);

/**
 * The rabby.io docs pages shown in these WebViews only have a light theme, so
 * keep the sheet chrome light in every app theme to match them.
 */
function getLightDocumentModalProps(
  baseProps: Partial<React.ComponentProps<typeof AppBottomSheetModal>>,
): Pick<
  BottomSheetModalProps,
  'handleStyle' | 'handleIndicatorStyle' | 'backgroundComponent'
> {
  return {
    handleStyle: StyleSheet.flatten([
      baseProps.handleStyle,
      { backgroundColor: LIGHT_DOCUMENT_BG },
    ]),
    handleIndicatorStyle: StyleSheet.flatten([
      baseProps.handleIndicatorStyle,
      { backgroundColor: ThemeColorsTurbo.light['neutral-line'] },
    ]),
    backgroundComponent: LightDocumentBackground,
  };
}

function getRemoveTokenConfirmModalProps(
  colorsTurbo: AppColorsTurboVariants,
): Pick<
  BottomSheetModalProps,
  'handleStyle' | 'handleIndicatorStyle' | 'backgroundComponent'
> {
  return {
    handleStyle: {
      height: 36,
      paddingTop: 18,
      backgroundColor: 'transparent',
    },
    handleIndicatorStyle: {
      width: 50,
      height: 6,
      backgroundColor: colorsTurbo['neutral-sheet-handle'],
    },
    backgroundComponent: props => (
      <LinearGradient
        style={props.style}
        colors={[colorsTurbo['neutral-bg-1'], colorsTurbo['neutral-bg-3']]}
        locations={[0.07453, 0.22418]}
      />
    ),
  };
}

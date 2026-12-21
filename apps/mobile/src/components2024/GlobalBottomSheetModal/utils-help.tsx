import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { AppColors2024Variants, ThemeColors2024 } from '@/constant/theme';
import type {
  BottomSheetBackgroundProps,
  BottomSheetModalProps,
} from '@gorhom/bottom-sheet';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { BackgroundComponent } from './BackgroundComponent';
import { APPROVAL_MODAL_NAMES, CreateParams, MODAL_NAMES } from './types';

const SIGN_APPROVAL_COMPONENTS: APPROVAL_MODAL_NAMES[] = [
  APPROVAL_MODAL_NAMES.SignTx,
  APPROVAL_MODAL_NAMES.SignText,
  APPROVAL_MODAL_NAMES.SignTypedData,
  APPROVAL_MODAL_NAMES.ETHSign,
];

export function makeBottomSheetProps({
  colors,
  createParams,
  linearGradientType: _linearGradientType,
}: {
  createParams?: Partial<CreateParams>;
  linearGradientType?: (CreateParams['bottomSheetModalProps'] &
    object)['linearGradientType'];
  colors: AppColors2024Variants;
}): Partial<React.ComponentProps<typeof AppBottomSheetModal>> {
  const inputProps = createParams?.bottomSheetModalProps;
  const linearGradientType =
    _linearGradientType ??
    createParams?.bottomSheetModalProps?.linearGradientType;
  const isSignApproval =
    createParams?.name === MODAL_NAMES.APPROVAL &&
    !!createParams?.approvalComponent &&
    SIGN_APPROVAL_COMPONENTS.includes(createParams.approvalComponent);

  const { handleBgColor } = (() => {
    if (createParams?.approvalComponent === APPROVAL_MODAL_NAMES.Connect) {
      return {
        // Match the Connect approval sheet's `neutral-bg-0` content wrapper
        // in light theme, as the legacy GlobalBottomSheetModal did.
        handleBgColor: colors['neutral-bg-0'],
      };
    }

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
        // Signing approval sheets used the legacy modal handle metrics (20pt).
        // Keep that geometry after the 2024 modal migration (QA 1714).
        paddingTop: 10,
        height: isSignApproval ? 20 : 36,
      },
      inputProps?.handleStyle,
    ]),
    handleIndicatorStyle: StyleSheet.flatten([
      {
        backgroundColor: colors['neutral-line'],
        height: isSignApproval ? 5 : 6,
        width: isSignApproval ? 44 : 50,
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

const LIGHT_DOCUMENT_BG = ThemeColors2024.light['neutral-bg-1'];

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
      { backgroundColor: ThemeColors2024.light['neutral-line'] },
    ]),
    backgroundComponent: LightDocumentBackground,
  };
}

function getRemoveTokenConfirmModalProps(
  colors2024: AppColors2024Variants,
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
      backgroundColor: colors2024['neutral-sheet-handle'],
    },
    backgroundComponent: props => (
      <LinearGradient
        style={props.style}
        colors={[colors2024['neutral-bg-1'], colors2024['neutral-bg-3']]}
        locations={[0.07453, 0.22418]}
      />
    ),
  };
}

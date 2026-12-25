import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { AppColors2024Variants, ThemeColors2024 } from '@/constant/theme';
import type { AppColorsVariants } from '@/utils/styles';
import type {
  BottomSheetBackgroundProps,
  BottomSheetModalProps,
} from '@gorhom/bottom-sheet';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { BackgroundComponent } from './BackgroundComponent';
import { APPROVAL_MODAL_NAMES, CreateParams, MODAL_NAMES } from './types';

// Keep the legacy GlobalBottomSheetModal approval handle rules while the
// approval modal moves onto the 2024 bottom-sheet host. These are the approval
// components whose legacy handle was transparent so the sheet content owns the
// top edge.
const APPROVAL_TRANSPARENT_HANDLE_COMPONENTS: APPROVAL_MODAL_NAMES[] = [
  APPROVAL_MODAL_NAMES.KeystoneHardwareWaiting,
  APPROVAL_MODAL_NAMES.LedgerHardwareWaiting,
  APPROVAL_MODAL_NAMES.PrivatekeyWaiting,
  APPROVAL_MODAL_NAMES.OneKeyHardwareWaiting,
  APPROVAL_MODAL_NAMES.TrezorHardwareWaiting,
  APPROVAL_MODAL_NAMES.WatchAddressWaiting,
  APPROVAL_MODAL_NAMES.ETHSign,
  APPROVAL_MODAL_NAMES.AddAsset,
  APPROVAL_MODAL_NAMES.AddChain,
  APPROVAL_MODAL_NAMES.Unknown,
];

export function makeBottomSheetProps({
  colors,
  classicalColors,
  createParams,
  linearGradientType: _linearGradientType,
}: {
  createParams?: Partial<CreateParams>;
  linearGradientType?: (CreateParams['bottomSheetModalProps'] &
    object)['linearGradientType'];
  colors: AppColors2024Variants;
  classicalColors?: AppColorsVariants;
}): Partial<React.ComponentProps<typeof AppBottomSheetModal>> {
  const inputProps = createParams?.bottomSheetModalProps;
  const linearGradientType =
    _linearGradientType ??
    createParams?.bottomSheetModalProps?.linearGradientType;
  const isApprovalSheet = createParams?.name === MODAL_NAMES.APPROVAL;
  const isViewRawDetails = createParams?.name === MODAL_NAMES.VIEW_RAW_DETAILS;
  const usesLegacyHandleGeometry = isApprovalSheet || isViewRawDetails;
  const approvalComponent = isApprovalSheet
    ? createParams?.approvalComponent
    : undefined;
  const isTransparentHandleApproval =
    !!approvalComponent &&
    APPROVAL_TRANSPARENT_HANDLE_COMPONENTS.includes(approvalComponent);

  // The content of these sheets paints `neutral-bg-0`. The background needs the
  // same surface, or it shows in another color until the content is mounted.
  const isBg0Sheet =
    createParams?.name === MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY ||
    createParams?.name === MODAL_NAMES.IMPORT_MORE_ADDRESS;
  const backgroundType = isApprovalSheet
    ? 'bg1'
    : linearGradientType ?? (isBg0Sheet ? 'bg0' : undefined);

  const { handleBgColor } = (() => {
    if (approvalComponent === APPROVAL_MODAL_NAMES.Connect) {
      return {
        // Match the Connect approval sheet's `neutral-bg-0` content wrapper
        // in light theme, as the legacy GlobalBottomSheetModal did.
        handleBgColor: colors['neutral-bg-0'],
      };
    }
    if (isTransparentHandleApproval) {
      return { handleBgColor: 'transparent' };
    }
    if (isApprovalSheet) {
      return { handleBgColor: colors['neutral-bg-1'] };
    }

    switch (createParams?.name) {
      case MODAL_NAMES.VIEW_RAW_DETAILS: {
        return {
          // ViewRawDetail content still uses the classical neutral-bg-2
          // surface, so match the handle to it (QA 1746).
          handleBgColor:
            classicalColors?.['neutral-bg-2'] ?? colors['neutral-bg-2'],
        };
      }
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
        // Approval sheets and ViewRawDetails used the legacy modal handle
        // metrics (20pt). Keep that geometry after the 2024 modal migration
        // (QA 1714 / QA 1746).
        paddingTop: 10,
        height: usesLegacyHandleGeometry ? 20 : 36,
      },
      inputProps?.handleStyle,
    ]),
    handleIndicatorStyle: StyleSheet.flatten([
      {
        backgroundColor: isViewRawDetails
          ? classicalColors?.['neutral-line'] ?? colors['neutral-line']
          : colors['neutral-line'],
        height: usesLegacyHandleGeometry ? 5 : 6,
        width: usesLegacyHandleGeometry ? 44 : 50,
      },
      inputProps?.handleIndicatorStyle,
    ]),
    ...(inputProps?.backdropComponent === undefined && {
      backgroundComponent: props => (
        <BackgroundComponent {...props} type={backgroundType} />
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

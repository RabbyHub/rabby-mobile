import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import type { BottomSheetBackgroundProps } from '@gorhom/bottom-sheet';
import { ThemeColors, ThemeColors2024 } from '@/constant/theme';
import { makeBottomSheetProps } from './utils-help';
import { APPROVAL_MODAL_NAMES, MODAL_NAMES } from './types';

jest.mock('./utils', () => ({}));
jest.mock('./BackgroundComponent', () => ({
  BackgroundComponent: () => null,
}));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');

const dark = ThemeColors2024.dark;
const light = ThemeColors2024.light;

function renderBackground(
  props: ReturnType<typeof makeBottomSheetProps>,
): Record<string, unknown> {
  const Background = props.backgroundComponent as React.FC<
    Partial<BottomSheetBackgroundProps>
  >;
  const { toJSON } = render(
    <Background
      pointerEvents="none"
      style={{ backgroundColor: dark['neutral-bg-1'] }}
    />,
  );
  const tree = toJSON() as { props: { style: unknown } };
  return StyleSheet.flatten(tree.props.style as any) as Record<string, unknown>;
}

describe('makeBottomSheetProps', () => {
  it.each([MODAL_NAMES.TIP_PRIVACY_POLICY, MODAL_NAMES.TIP_TERM_OF_USE])(
    'keeps the %s sheet chrome light in the dark theme',
    name => {
      const props = makeBottomSheetProps({
        colors: dark,
        createParams: { name },
      });

      expect(StyleSheet.flatten(props.handleStyle)).toMatchObject({
        backgroundColor: light['neutral-bg-1'],
        height: 36,
      });
      expect(StyleSheet.flatten(props.handleIndicatorStyle)).toMatchObject({
        backgroundColor: light['neutral-line'],
        width: 50,
      });
      expect(renderBackground(props)).toMatchObject({
        backgroundColor: light['neutral-bg-1'],
      });
    },
  );

  it('keeps the theme handle color for other sheets', () => {
    const props = makeBottomSheetProps({
      colors: dark,
      createParams: { name: MODAL_NAMES.TIP_UPGRADE },
    });

    expect(StyleSheet.flatten(props.handleStyle)).toMatchObject({
      backgroundColor: dark['neutral-bg-1'],
      height: 36,
    });
    expect(StyleSheet.flatten(props.handleIndicatorStyle)).toMatchObject({
      backgroundColor: dark['neutral-line'],
      height: 6,
      width: 50,
    });
  });

  it('matches the Connect approval handle to its neutral-bg-0 content', () => {
    const lightProps = makeBottomSheetProps({
      colors: light,
      createParams: {
        name: MODAL_NAMES.APPROVAL,
        approvalComponent: APPROVAL_MODAL_NAMES.Connect,
      },
    });
    expect(StyleSheet.flatten(lightProps.handleStyle)).toMatchObject({
      backgroundColor: light['neutral-bg-0'],
      height: 20,
    });
    expect(StyleSheet.flatten(lightProps.handleIndicatorStyle)).toMatchObject({
      height: 5,
      width: 44,
    });

    const darkProps = makeBottomSheetProps({
      colors: dark,
      createParams: {
        name: MODAL_NAMES.APPROVAL,
        approvalComponent: APPROVAL_MODAL_NAMES.Connect,
      },
    });
    expect(StyleSheet.flatten(darkProps.handleStyle)).toMatchObject({
      backgroundColor: dark['neutral-bg-0'],
    });
  });

  it.each([
    MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY,
    MODAL_NAMES.IMPORT_MORE_ADDRESS,
  ])(
    'paints the %s sheet in its content color before the content mounts',
    name => {
      const props = makeBottomSheetProps({
        colors: light,
        createParams: { name },
      });
      const background = (props.backgroundComponent as Function)({});

      expect(background.props.type).toBe('bg0');
      expect(StyleSheet.flatten(props.handleStyle)).toMatchObject({
        backgroundColor: light['neutral-bg-0'],
      });
    },
  );

  it('keeps an explicit background type for the chain selector sheet', () => {
    const props = makeBottomSheetProps({
      colors: light,
      createParams: { name: MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY },
      linearGradientType: 'bg1',
    });

    expect((props.backgroundComponent as Function)({}).props.type).toBe('bg1');
  });

  it('keeps the legacy handle geometry for approval sheets', () => {
    const props = makeBottomSheetProps({
      colors: light,
      createParams: {
        name: MODAL_NAMES.APPROVAL,
        approvalComponent: APPROVAL_MODAL_NAMES.SignTx,
      },
    });
    expect(StyleSheet.flatten(props.handleStyle)).toMatchObject({
      height: 20,
      paddingTop: 10,
    });
    expect(StyleSheet.flatten(props.handleIndicatorStyle)).toMatchObject({
      height: 5,
      width: 44,
    });
  });

  it('restores the legacy handle chrome for ViewRawDetails', () => {
    const props = makeBottomSheetProps({
      colors: light,
      classicalColors: ThemeColors.light,
      createParams: { name: MODAL_NAMES.VIEW_RAW_DETAILS },
    });
    expect(StyleSheet.flatten(props.handleStyle)).toMatchObject({
      backgroundColor: ThemeColors.light['neutral-bg-2'],
      height: 20,
      paddingTop: 10,
    });
    expect(StyleSheet.flatten(props.handleIndicatorStyle)).toMatchObject({
      backgroundColor: ThemeColors.light['neutral-line'],
      height: 5,
      width: 44,
    });

    const darkProps = makeBottomSheetProps({
      colors: dark,
      classicalColors: ThemeColors.dark,
      createParams: { name: MODAL_NAMES.VIEW_RAW_DETAILS },
    });
    expect(StyleSheet.flatten(darkProps.handleStyle)).toMatchObject({
      backgroundColor: ThemeColors.dark['neutral-bg-2'],
      height: 20,
    });
  });

  it('keeps the neutral-bg-1 handle and solid sheet background for default approvals', () => {
    const props = makeBottomSheetProps({
      colors: dark,
      createParams: {
        name: MODAL_NAMES.APPROVAL,
        approvalComponent: APPROVAL_MODAL_NAMES.SignText,
      },
    });
    expect(StyleSheet.flatten(props.handleStyle)).toMatchObject({
      backgroundColor: dark['neutral-bg-1'],
      height: 20,
    });
    expect(StyleSheet.flatten(props.handleIndicatorStyle)).toMatchObject({
      backgroundColor: dark['neutral-line'],
      height: 5,
      width: 44,
    });
  });

  it.each([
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
  ])('keeps the legacy transparent handle for %s approvals', component => {
    const props = makeBottomSheetProps({
      colors: light,
      createParams: {
        name: MODAL_NAMES.APPROVAL,
        approvalComponent: component,
      },
    });
    expect(StyleSheet.flatten(props.handleStyle)).toMatchObject({
      backgroundColor: 'transparent',
      height: 20,
    });
    expect(StyleSheet.flatten(props.handleIndicatorStyle)).toMatchObject({
      height: 5,
      width: 44,
    });
  });
});

import { ThemeColorsTurbo } from '@/constant/theme';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { colord } from 'colord';
import { PERPS_PRO_DIALOG_TOKENS } from '../common/perpsProDialogVisual';
let mockThemeMode: 'light' | 'dark' | undefined;
jest.mock('../common/PerpsProDialogBackdrop', () => ({
  PerpsProDialogBackdrop: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 34, left: 0, right: 0, top: 47 }),
}));
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Portal, PortalProvider } from '@gorhom/portal';
import { Keyboard, StyleSheet, View } from 'react-native';

const mockInputBlur = jest.fn();
const mockInputFocus = jest.fn();
const mockInputSetNativeProps = jest.fn();
const mockKeyboardDismiss = jest
  .spyOn(Keyboard, 'dismiss')
  .mockImplementation(jest.fn());

jest.mock(
  '@/assets2024/icons/perps/PerpsProMarginAlarm.svg',
  () => require('react-native').View,
);
jest.mock(
  '@/assets2024/icons/perps/PerpsProMarginWarning.svg',
  () => require('react-native').View,
);
jest.mock('@/components/AutoLockView', () => require('react-native').View);
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      (
        {
          children,
          ...props
        }: { children: React.ReactNode; [key: string]: unknown },
        ref: React.Ref<unknown>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          close: jest.fn(),
          present: jest.fn(),
        }));
        return ReactModule.createElement(
          View,
          { ...props, testID: 'manage-margin-modal' },
          ReactModule.createElement(props.backgroundComponent, {
            style: props.backgroundStyle,
            testID: 'dialog-background',
          }),
          children,
        );
      },
    ),
  };
});
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
  TextInput: require('react-native').TextInput,
}));
jest.mock('@/components2024/Button', () => ({
  Button: ({ onPress, title, ...props }: Record<string, unknown>) => {
    const ReactModule = require('react');
    const { Pressable, Text } = require('react-native');
    return ReactModule.createElement(
      Pressable,
      { ...props, onPress },
      ReactModule.createElement(Text, null, title),
    );
  },
}));
// Keep the real background factory and renderer; only the native gradient is stubbed.
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({
    getStyle,
  }: { getStyle?: (input: object) => object } = {}) => {
    const colorsTurbo = mockThemeMode
      ? require('@/constant/theme').ThemeColorsTurbo[mockThemeMode]
      : new Proxy({}, { get: (_target, key) => String(key) });
    return {
      colorsTurbo,
      isLight: mockThemeMode !== 'dark',
      styles: getStyle?.({
        colorsTurbo,
        isLight: mockThemeMode !== 'dark',
        safeAreaInsets: { bottom: 34 },
      }),
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  return {
    BottomSheetTextInput: ReactModule.forwardRef(
      (props: object, ref: React.Ref<unknown>) => {
        ReactModule.useImperativeHandle(ref, () => ({
          blur: mockInputBlur,
          focus: mockInputFocus,
          setNativeProps: mockInputSetNativeProps,
        }));
        return ReactModule.createElement(require('react-native').TextInput, {
          ...props,
          testBottomSheetInputHost: true,
        });
      },
    ),
    BottomSheetView: require('react-native').View,
  };
});
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));
jest.mock('../common/perpsProSheetNavigationRegistry', () => ({
  usePerpsProSheetNavigationRegistration: jest.fn(),
}));
jest.mock('./PerpsProManageMarginSlider', () => ({
  PerpsProManageMarginSlider: (props: object) => {
    const ReactModule = require('react');
    return ReactModule.createElement(require('react-native').View, {
      ...props,
      testID: 'manage-margin-slider',
    });
  },
}));

import type { PerpsProManageMarginView } from '../../scene/usePerpsProManageMargin';
import { PerpsProManageMarginSheet } from './PerpsProManageMarginSheet';
import { PerpsProManageMarginAmountRow } from './PerpsProManageMarginAmountRow';

const baseView: PerpsProManageMarginView = {
  currentLiquidationDistance: '0.2',
  currentLiquidationPrice: '80',
  currentMargin: '20',
  direction: 'long',
  displayPair: 'BTC-USDC',
  entryPrice: '95',
  leverage: 10,
  markPrice: '100',
  projectedLiquidationDistance: '0.3',
  projectedLiquidationPrice: '70',
  pxDecimals: 2,
  quoteAsset: 'USDC',
  range: {
    addOnly: false,
    current: '20',
    displayMin: '10.1',
    hasRepresentableRange: true,
    max: '25',
    min: '10.1',
    rawMax: '25',
    rawMin: '10.1',
  },
  sourceTag: null,
  targetState: 'valid',
};

const renderSheet = (
  overrides: Partial<
    React.ComponentProps<typeof PerpsProManageMarginSheet>
  > = {},
) => {
  const props: React.ComponentProps<typeof PerpsProManageMarginSheet> = {
    dirty: true,
    draft: '20',
    onBeginEditing: jest.fn(),
    onChangeDraft: jest.fn(),
    onClose: jest.fn(),
    onConfirm: jest.fn(),
    onSelectTarget: jest.fn(),
    pending: false,
    view: baseView,
    visible: true,
    ...overrides,
  };
  return {
    props,
    ...render(<PerpsProManageMarginSheet {...props} />),
  };
};

describe('PerpsProManageMarginSheet', () => {
  it('keeps every portal commit in sync and the native input width stable while editing', () => {
    // Real Portal scheduling is essential: the parent draft can reach its host
    // one commit later than DecimalTextInput's local editing buffer.
    const Harness = () => {
      const [draft, setDraft] = React.useState('1');
      return (
        <Portal>
          <PerpsProManageMarginAmountRow
            draft={draft}
            onBeginEditing={jest.fn()}
            onChangeDraft={setDraft}
            onSelectTarget={setDraft}
            pending={false}
            range={baseView.range}
          />
        </Portal>
      );
    };
    const commits: Array<{ measure: string; input: string }> = [];
    let readCommit = () => {};
    render(
      <React.Profiler id="margin-portal" onRender={() => readCommit()}>
        <PortalProvider>
          <Harness />
        </PortalProvider>
      </React.Profiler>,
    );
    const input = screen.getByTestId('perps-pro-manage-margin-input');
    fireEvent(screen.getByTestId('perps-pro-manage-margin-unit'), 'layout', {
      nativeEvent: { layout: { width: 22, height: 42, x: 0, y: 0 } },
    });
    const viewport = () =>
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-input-viewport').props
          .style,
      );
    const initialViewport = viewport();
    expect(initialViewport).toMatchObject({
      left: 22,
      right: 0,
      position: 'absolute',
    });
    readCommit = () =>
      commits.push({
        input: screen.getByTestId('perps-pro-manage-margin-input').props.value,
        measure: screen.getByTestId('perps-pro-manage-margin-input-measure', {
          includeHiddenElements: true,
        }).props.children,
      });
    mockInputSetNativeProps.mockClear();
    for (const value of [
      '12',
      '123',
      '1234',
      '1234.',
      '1234.5',
      '1234.56',
      '12.56',
      '',
      '0.',
      '0.01',
    ]) {
      commits.length = 0;
      fireEvent.changeText(input, value);
      expect(commits.length).toBeGreaterThan(0);
      for (const commit of commits) {
        expect(commit.measure).toBe(commit.input || '0');
      }
      expect(input.props.value).toBe(value);
      expect(viewport()).toEqual(initialViewport);
      expect(screen.getByTestId('perps-pro-manage-margin-input')).toBe(input);
    }
    expect(mockInputSetNativeProps).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('perps-pro-manage-margin-max'));
    expect(input.props.value).toBe('25');
    fireEvent.press(screen.getByTestId('perps-pro-manage-margin-min'));
    expect(input.props.value).toBe('10.1');
    expect(viewport()).toEqual(initialViewport);
  });
  it.each(['light', 'dark'] as const)(
    'renders the %s sheet background behind all three margin cards',
    mode => {
      mockThemeMode = mode;
      renderSheet();
      const colors = ThemeColorsTurbo[mode];
      const background = StyleSheet.flatten(
        screen.getByTestId('dialog-background').props.style,
      ).backgroundColor;
      expect(background).toBe(colors['neutral-bg-0']);
      expect(
        StyleSheet.flatten(
          screen.getByTestId('manage-margin-modal').props.handleStyle,
        ).backgroundColor,
      ).toBe(background);
      const cards = screen
        .UNSAFE_getAllByType(View)
        .map(view => StyleSheet.flatten(view.props.style))
        .filter(style => style?.borderRadius === 12);
      expect(cards).toHaveLength(3);
      // Figma 86609:345881: the editable margin card is bg-5.
      expect(cards.map(card => card.backgroundColor)).toEqual([
        colors[mode === 'light' ? 'neutral-bg-1' : 'neutral-bg-3'],
        colors['neutral-bg-5'],
        colors[mode === 'light' ? 'neutral-bg-1' : 'neutral-bg-3'],
      ]);
      for (const card of cards) {
        expect(card.backgroundColor).not.toBe(background);
      }
    },
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockThemeMode = undefined;
  });

  it('matches the normal 580-point Figma geometry and dynamic market facts', () => {
    renderSheet();

    expect(screen.getByTestId('manage-margin-modal').props.snapPoints).toEqual([
      580,
    ]);
    expect(screen.getByTestId('manage-margin-modal').props).toMatchObject({
      android_keyboardInputMode: 'adjustPan',
      enableDynamicSizing: false,
      keyboardBehavior: 'interactive',
      keyboardBlurBehavior: 'restore',
    });
    expect(screen.getByText('BTC-USDC')).toBeTruthy();
    expect(screen.getByText('95.00')).toBeTruthy();
    expect(screen.getByText('100.00')).toBeTruthy();
    expect(screen.getByText('10.10')).toBeTruthy();
    expect(screen.getByText('25.00')).toBeTruthy();
    expect(
      screen.queryByTestId('perps-pro-manage-margin-source-tag'),
    ).toBeNull();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-amount-card').props.style,
      ),
    ).toMatchObject({ borderRadius: 12, height: 162, top: 178 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-amount-row').props.style,
      ),
    ).toMatchObject({
      alignItems: 'flex-start',
      flexDirection: 'row',
      height: 62,
      justifyContent: 'space-between',
      left: 16,
      right: 16,
      top: 44,
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-min').props.style,
      ),
    ).toMatchObject({ height: 26, width: 32 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-max').props.style,
      ),
    ).toMatchObject({ height: 26, width: 40 });
    expect(
      StyleSheet.flatten(
        screen.getByText('page.perps.pro.positions.max').props.style,
      ).textTransform,
    ).toBeUndefined();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-amount-editor').props.style,
      ),
    ).toMatchObject({ height: 42, left: 36, right: 44 });
    expect(
      StyleSheet.flatten(
        screen.getByText('page.perps.pro.positions.margin (USDC)').props.style,
      ),
    ).toMatchObject({ left: 16, top: 16 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-risk').props.style,
      ).top,
    ).toBe(352);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-footer').props.style,
      ).bottom,
    ).toBe(36);
  });

  it('uses the shared metadata and direction-leverage tag contracts', () => {
    renderSheet({
      view: { ...baseView, sourceTag: 'xyz' },
    });

    const sourceTagStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-manage-margin-source-tag').props.style,
    );
    expect(sourceTagStyle).toMatchObject({
      backgroundColor: 'neutral-bg-5',
      borderRadius: 4,
      paddingHorizontal: 4,
      paddingVertical: 1,
    });
    expect(sourceTagStyle.borderColor).toBeUndefined();
    expect(sourceTagStyle.borderWidth).toBeUndefined();
    expect(
      StyleSheet.flatten(screen.getByText('xyz').props.style),
    ).toMatchObject({
      color: 'neutral-foot',
      ...RoundedFontStyles.medium,
      fontSize: 12,
      lineHeight: 16,
    });

    const directionTagStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-manage-margin-direction-tag').props.style,
    );
    expect(directionTagStyle).toMatchObject({
      backgroundColor: 'green-light-1',
      borderRadius: 4,
      paddingHorizontal: 4,
      paddingVertical: 1,
    });
    expect(directionTagStyle.borderColor).toBeUndefined();
    expect(directionTagStyle.borderWidth).toBeUndefined();
    expect(
      StyleSheet.flatten(
        screen.getByText('page.perps.pro.positions.long 10x').props.style,
      ),
    ).toMatchObject({
      color: 'green-default',
      fontSize: 12,
      fontWeight: '500',
      lineHeight: 16,
    });
  });

  it('uses the negative direction-leverage tag contract for Short', () => {
    renderSheet({
      view: { ...baseView, direction: 'short' },
    });

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-direction-tag').props.style,
      ),
    ).toMatchObject({
      backgroundColor: 'red-light-1',
      borderRadius: 4,
    });
    expect(
      StyleSheet.flatten(
        screen.getByText('page.perps.pro.positions.short 10x').props.style,
      ),
    ).toMatchObject({ color: 'red-default', fontSize: 12, lineHeight: 16 });
  });

  it('reserves the error line without shifting the slider or risk facts', () => {
    renderSheet({
      draft: '9',
      view: { ...baseView, targetState: 'belowMin' },
    });

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-warning').props.style,
      ),
    ).toMatchObject({ left: 52, right: 60, top: 90 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-amount-card').props.style,
      ).height,
    ).toBe(162);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-manage-margin-risk').props.style,
      ).top,
    ).toBe(352);
  });

  it('renders unavailable liquidation prices with double dashes', () => {
    renderSheet({
      view: {
        ...baseView,
        currentLiquidationPrice: null,
        projectedLiquidationPrice: null,
      },
    });

    expect(screen.getByText('--→ --')).toBeTruthy();
    expect(screen.queryByText('-→ -')).toBeNull();
  });

  it('renders current and projected liquidation floors as zero and 100%', () => {
    renderSheet({
      view: {
        ...baseView,
        currentLiquidationDistance: '1',
        currentLiquidationPrice: '0',
        projectedLiquidationDistance: '1',
        projectedLiquidationPrice: '0',
      },
    });

    expect(screen.getByText('0→ 0')).toBeTruthy();
    expect(screen.getByText('100.00%→ 100.00%')).toBeTruthy();
  });

  it('sanitizes decimal input and wires Min, Max, slider, and confirm actions', () => {
    const { props } = renderSheet();

    fireEvent.changeText(
      screen.getByTestId('perps-pro-manage-margin-input'),
      '0012a.345',
    );
    expect(props.onChangeDraft).toHaveBeenCalledWith('12.34');
    expect(mockInputSetNativeProps).toHaveBeenCalledWith({ text: '12.34' });

    fireEvent.press(screen.getByTestId('perps-pro-manage-margin-min'));
    fireEvent.press(screen.getByTestId('perps-pro-manage-margin-max'));
    fireEvent(
      screen.getByTestId('manage-margin-slider'),
      'valueChange',
      '18.5',
    );
    expect(props.onSelectTarget).toHaveBeenNthCalledWith(1, '10.1');
    expect(props.onSelectTarget).toHaveBeenNthCalledWith(2, '25');
    expect(props.onSelectTarget).toHaveBeenNthCalledWith(3, '18.5');

    fireEvent.press(screen.getByTestId('perps-pro-manage-margin-confirm'));
    expect(mockInputBlur).toHaveBeenCalled();
    expect(mockKeyboardDismiss).toHaveBeenCalled();
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('locks all mutations while the request outcome is pending', () => {
    const { props } = renderSheet({ pending: true });

    expect(screen.getByTestId('manage-margin-slider').props.disabled).toBe(
      true,
    );
    expect(
      screen.getByTestId('perps-pro-manage-margin-confirm').props.loading,
    ).toBe(true);
    expect(
      screen.getByTestId('perps-pro-manage-margin-confirm').props.loadingProps,
    ).toEqual({ color: PERPS_PRO_DIALOG_TOKENS.actionForeground });
    fireEvent.press(screen.getByTestId('perps-pro-manage-margin-confirm'));
    expect(props.onConfirm).not.toHaveBeenCalled();
    expect(
      screen.getByTestId('perps-pro-manage-margin-input').props.editable,
    ).toBe(false);
  });

  it('freezes the complete interactive presentation while pending', () => {
    const { props, rerender } = renderSheet();
    const refreshedView: PerpsProManageMarginView = {
      ...baseView,
      currentLiquidationDistance: '0.1',
      currentLiquidationPrice: '85',
      entryPrice: '96',
      markPrice: '101',
      projectedLiquidationDistance: '0.15',
      projectedLiquidationPrice: '82',
      range: {
        ...baseView.range!,
        current: '30',
        displayMin: '15',
        max: '40',
        min: '15',
        rawMax: '40',
        rawMin: '15',
      },
      targetState: 'aboveMax',
    };

    rerender(
      <PerpsProManageMarginSheet
        {...props}
        draft="45"
        pending
        view={refreshedView}
      />,
    );

    expect(screen.getByText('95.00')).toBeTruthy();
    expect(screen.getByText('100.00')).toBeTruthy();
    expect(screen.getByText('10.10')).toBeTruthy();
    expect(screen.getByText('25.00')).toBeTruthy();
    expect(screen.queryByText('96.00')).toBeNull();
    expect(screen.queryByText('40.00')).toBeNull();
    expect(screen.queryByTestId('perps-pro-manage-margin-warning')).toBeNull();
    expect(
      screen.getByTestId('perps-pro-manage-margin-input').props.value,
    ).toBe('20');
    expect(screen.getByTestId('manage-margin-slider').props).toMatchObject({
      disabled: true,
      dimWhenDisabled: false,
      maximum: '25',
      minimum: '10.1',
      value: '20',
    });
    expect(screen.getByText('80.00→ 70.00')).toBeTruthy();
    expect(screen.getByText('20.00%→ 30.00%')).toBeTruthy();

    rerender(
      <PerpsProManageMarginSheet
        {...props}
        draft="35"
        pending={false}
        view={{ ...refreshedView, targetState: 'valid' }}
      />,
    );

    expect(screen.getByText('96.00')).toBeTruthy();
    expect(screen.getByText('40.00')).toBeTruthy();
    expect(
      screen.getByTestId('perps-pro-manage-margin-input').props.value,
    ).toBe('35');
    expect(screen.getByTestId('manage-margin-slider').props).toMatchObject({
      disabled: false,
      dimWhenDisabled: false,
      maximum: '40',
      minimum: '15',
      value: '35',
    });
  });

  it('uses the visible current margin as the no-op slider endpoint', () => {
    const { props } = renderSheet({
      dirty: false,
      draft: '0.32',
      view: {
        ...baseView,
        currentMargin: '0.324',
        range: {
          addOnly: true,
          current: '0.324',
          displayMin: '0.32',
          hasRepresentableRange: true,
          max: '36.32',
          min: '0.33',
          rawMax: '36.324',
          rawMin: '0.324',
        },
        targetState: 'noChange',
      },
    });

    expect(screen.getByText('0.32')).toBeTruthy();
    expect(screen.getByTestId('manage-margin-slider').props).toMatchObject({
      maximum: '36.32',
      minimum: '0.32',
      value: '0.32',
    });
    expect(
      screen.getByTestId('perps-pro-manage-margin-confirm').props
        .accessibilityState,
    ).toEqual({ disabled: true });

    fireEvent.press(screen.getByTestId('perps-pro-manage-margin-min'));
    expect(props.onSelectTarget).toHaveBeenCalledWith('0.32');
  });
  it.each(['light', 'dark'] as const)(
    'keeps %s cards distinct and pending button appearance disabled',
    mode => {
      mockThemeMode = mode;
      const colors = ThemeColorsTurbo[mode];
      const { props, rerender } = renderSheet();
      const sheet = screen.getByTestId('manage-margin-modal');
      const card = screen.getByTestId('perps-pro-manage-margin-amount-card');
      expect(
        StyleSheet.flatten(sheet.props.backgroundStyle).backgroundColor,
      ).toBe(colors['neutral-bg-0']);
      expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe(
        colors['neutral-bg-5'],
      );
      expect(StyleSheet.flatten(card.props.style).backgroundColor).not.toBe(
        StyleSheet.flatten(sheet.props.backgroundStyle).backgroundColor,
      );
      const input = screen.getByTestId('perps-pro-manage-margin-input');
      expect(input.props.cursorColor).toBe(PERPS_PRO_DIALOG_TOKENS.inputCursor);
      expect(input.props.selectionColor).toBe(
        PERPS_PRO_DIALOG_TOKENS.inputCursor,
      );
      expect(StyleSheet.flatten(input.props.style).color).toBe(
        colors['neutral-title-1'],
      );
      const confirm = screen.getByTestId('perps-pro-manage-margin-confirm');
      expect(confirm.props.height).toBe(52);
      expect(
        StyleSheet.flatten(confirm.props.buttonStyle).backgroundColor,
      ).toBe(PERPS_PRO_DIALOG_TOKENS.actionBackground);
      rerender(<PerpsProManageMarginSheet {...props} pending />);
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-manage-margin-confirm').props
            .buttonStyle,
        ).backgroundColor,
      ).toBe(
        colord(PERPS_PRO_DIALOG_TOKENS.actionBackground)
          .alpha(0.4)
          .toRgbString(),
      );
      expect(
        screen.getByTestId('manage-margin-modal').props.backdropProps,
      ).toEqual({ pressBehavior: 'none' });
    },
  );
});

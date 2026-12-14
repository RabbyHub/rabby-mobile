import { PerpsProCheckboxIcon } from '../common/PerpsProCheckboxIcon';
import { ThemeColorsTurbo } from '@/constant/theme';
import { RoundedFontStyles } from '@/core/utils/fonts';
let mockThemeMode: 'light' | 'dark' | undefined;
beforeEach(() => {
  mockThemeMode = undefined;
});
jest.mock('@/core/apis/autoLock', () => ({ uiRefreshTimeout: jest.fn() }));
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import React from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { perpsProKeyboardSession } from '../common/perpsProKeyboardSession';

jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true }));
jest.mock('react-native-reanimated', () => ({
  useAnimatedReaction: jest.fn(),
}));

const mockModalProps = jest.fn();
const mockPresent = jest.fn();
const mockClose = jest.fn();
const mockOpenFieldExplanation = jest.fn();

jest.mock('@/assets2024/icons/perps/PerpsProInfoCheckboxChecked.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});
jest.mock('@/components/AutoLockView', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: object) => ReactModule.createElement(View, props),
  };
});
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      (props: any, ref: React.Ref<unknown>) => {
        ReactModule.useImperativeHandle(ref, () => ({
          close: mockClose,
          present: mockPresent,
        }));
        mockModalProps(props);
        return ReactModule.createElement(
          View,
          { testID: 'bottom-sheet' },
          ReactModule.createElement(props.backgroundComponent, {
            style: props.backgroundStyle,
            testID: 'dialog-background',
          }),
          props.children,
        );
      },
    ),
  };
});
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
  TextInput: require('react-native').TextInput,
}));
jest.mock('@/components2024/Button', () => {
  const ReactModule = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    Button: (props: any) =>
      ReactModule.createElement(
        Pressable,
        {
          accessibilityRole: 'button',
          disabled: props.disabled,
          onPress: props.onPress,
          testID: props.testID,
        },
        ReactModule.createElement(Text, null, props.title),
      ),
  };
});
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
        safeAreaInsets: { bottom: 0 },
      }),
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));
jest.mock('@/utils/modalGate', () => ({ useRegisterBlockingModal: jest.fn() }));
jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  const {
    ScrollView: NativeScrollView,
    TextInput,
    View,
  } = require('react-native');
  return {
    BottomSheetBackdrop: (props: object) =>
      ReactModule.createElement(View, props),
    ANIMATION_STATUS: { STOPPED: 2 },
    SCROLLABLE_STATUS: { UNLOCKED: 1 },
    useBottomSheetInternal: () => ({
      animatedAnimationState: { value: { status: 2 } },
      animatedScrollableStatus: { value: 1 },
    }),
    BottomSheetScrollView: NativeScrollView,
    BottomSheetTextInput: ReactModule.forwardRef(
      (props: object, ref: unknown) =>
        ReactModule.createElement(TextInput, { ...props, ref }),
    ),
    BottomSheetView: (props: object) => ReactModule.createElement(View, props),
  };
});
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../common/perpsProSheetNavigationRegistry', () => ({
  usePerpsProSheetNavigationRegistration: jest.fn(),
}));
jest.mock('../common/usePerpsProDismissKeyboard', () => ({
  usePerpsProDismissKeyboard: () => (action: () => void) => action(),
}));
jest.mock('../common/PerpsProFieldExplanationContext', () => ({
  usePerpsProFieldExplanation: () => mockOpenFieldExplanation,
}));
jest.mock('../common/usePerpsProSliderHaptics', () => ({
  usePerpsProSliderHaptics: () => ({
    onSlidingComplete: jest.fn(),
    onSlidingStart: jest.fn(),
    onValueChange: jest.fn(),
  }),
}));
jest.mock('../common/PerpsProSlider', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProSlider: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'perps-pro-slider',
      }),
  };
});
jest.mock('../../scene/usePerpsProPositionMark', () => ({
  usePerpsProPositionMark: () => ({ markPrice: '100' }),
}));

import type { PerpsOpenOrderViewModel } from '../../model/openOrder';
import type { PerpsPositionViewModel } from '../../model/position';
import type {
  PerpsProOpenOrderEditEditorState,
  PerpsProOpenOrderEditReviewState,
} from '../../scene/usePerpsProOpenOrderEdit';
import { PerpsProBasicOrderEditSheet } from './PerpsProBasicOrderEditSheet';
import { PerpsProConditionalOrderEditSheet } from './PerpsProConditionalOrderEditSheet';
import { PerpsProOpenOrderEditConfirmationSheet } from './PerpsProOpenOrderEditConfirmationSheet';

const order = (
  overrides: Partial<PerpsOpenOrderViewModel> = {},
): PerpsOpenOrderViewModel => ({
  amountBase: '1',
  amountQuote: '100',
  category: 'basic',
  cloid: null,
  coin: 'BTC',
  displayAmountQuote: '100',
  editKind: 'limit',
  executionPrice: '100',
  executionPriceKind: 'limit',
  filledQuote: '50',
  filledRatio: '0.5',
  filledSize: '0.5',
  hasChildren: false,
  isPositionTpsl: false,
  isTopLevel: true,
  isTrigger: false,
  limitPrice: '100',
  key: 'basic:BTC:1',
  oid: 1,
  orderType: 'Limit',
  reduceOnly: false,
  remainingSize: '0.5',
  side: 'buy',
  tif: 'Gtc',
  timestamp: 1,
  triggerCondition: null,
  triggerKind: null,
  triggerPrice: null,
  ...overrides,
});

const position = {
  baseSize: '1',
  coin: 'BTC',
  direction: 'long',
  entryPrice: '90',
  key: 'BTC',
  tpslOrders: [],
} as PerpsPositionViewModel;

const market = {
  dexId: '',
  displayBase: 'BTC',
  displayPair: 'BTCUSDC',
  markPrice: '100',
  marketKey: 'hyperliquid::BTC',
  pxDecimals: 2,
  quoteAsset: 'USDC',
  sourceTag: 'xyz',
  szDecimals: 3,
};

const basicEditor = {
  account: { address: '0x1', type: 'watch' },
  amountUnit: 'quote',
  category: 'basic',
  leverageConfiguration: { type: 'cross', value: 20 },
  market,
  order: order(),
} as Extract<PerpsProOpenOrderEditEditorState, { category: 'basic' }>;

const conditionalEditor = {
  ...basicEditor,
  category: 'conditional',
  order: order({
    category: 'conditional',
    editKind: 'triggerMarket',
    executionPrice: null,
    executionPriceKind: 'market',
    isTrigger: true,
    limitPrice: '101.2',
    orderType: 'Take Profit Market',
    reduceOnly: true,
    side: 'sell',
    triggerKind: 'takeProfit',
    triggerPrice: '110',
  }),
  position,
} as Extract<PerpsProOpenOrderEditEditorState, { category: 'conditional' }>;

// Component coverage: keep the real input/context/session/viewport chain;
// native IME events and Gorhom layout remain process-boundary substitutes.
describe('Android open order edit keyboard avoidance', () => {
  const listeners = new Map<string, (...args: any[]) => void>();
  const keyboardMetrics = {
    height: 300,
    screenX: 0,
    screenY: 500,
    width: 393,
  };
  const showKeyboard = () =>
    act(() => {
      jest.spyOn(Keyboard, 'metrics').mockReturnValue(keyboardMetrics);
      perpsProKeyboardSession.setAndroidKeyboardVisible(true);
      listeners.get('keyboardDidShow')?.({ endCoordinates: keyboardMetrics });
    });
  const hideKeyboard = () =>
    act(() => {
      jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
      perpsProKeyboardSession.setAndroidKeyboardVisible(false);
      listeners.get('keyboardDidHide')?.();
    });
  const getInput = (field: string) =>
    screen.getByLabelText(`page.perps.pro.openOrders.${field}`);
  const getModalProps = () => mockModalProps.mock.calls.at(-1)![0];
  const cases = [
    { kind: 'basic', height: 444, fields: ['price', 'amount'] },
    {
      kind: 'conditionalMarket',
      height: 620,
      fields: ['triggerPrice', 'amount'],
    },
    {
      kind: 'conditionalLimit',
      height: 620,
      fields: ['triggerPrice', 'limitPrice', 'amount'],
    },
  ] as const;
  const makeEditor = (
    kind: (typeof cases)[number]['kind'],
    { coveredByReview = false, visible = true, onReview = jest.fn() } = {},
  ) =>
    kind === 'basic' ? (
      <PerpsProBasicOrderEditSheet
        coveredByReview={coveredByReview}
        editor={basicEditor}
        onClose={mockClose}
        onReview={onReview}
        visible={visible}
      />
    ) : (
      <PerpsProConditionalOrderEditSheet
        coveredByReview={coveredByReview}
        editor={
          kind === 'conditionalLimit'
            ? {
                ...conditionalEditor,
                order: { ...conditionalEditor.order, editKind: 'triggerLimit' },
              }
            : conditionalEditor
        }
        onClose={mockClose}
        onReview={onReview}
        position={position}
        visible={visible}
      />
    );

  beforeEach(() => {
    jest.clearAllMocks();
    listeners.clear();
    jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
    jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((event, callback) => {
        listeners.set(event, callback);
        return { remove: () => listeners.delete(event) };
      });
    perpsProKeyboardSession.setEnabled(true);
  });
  afterEach(() => {
    cleanup();
    perpsProKeyboardSession.setEnabled(false);
    jest.restoreAllMocks();
  });

  it.each(cases)(
    'reserves Done space for every $kind field without remounting inputs',
    ({ kind, height, fields }) => {
      render(makeEditor(kind));
      expect(getModalProps().snapPoints).toEqual([height]);
      const firstInput = getInput(fields[0]);
      fireEvent(firstInput, 'focus');
      const firstOwner = perpsProKeyboardSession.getSnapshot();
      expect(firstOwner?.sheetId).toBeDefined();
      expect(getModalProps().snapPoints).toEqual([height]);
      showKeyboard();

      for (const field of fields) {
        const input = getInput(field);
        fireEvent(input, 'focus');
        const owner = perpsProKeyboardSession.getSnapshot();
        expect(owner).toMatchObject({
          minimum: null,
          scrollTrade: false,
          sheetId: firstOwner!.sheetId,
        });
        fireEvent.changeText(input, field === 'amount' ? '20' : '120');
        expect(getModalProps().snapPoints).toEqual([height + 48]);
        expect(getInput(field)).toBe(input);
        expect(perpsProKeyboardSession.getSnapshot()?.id).toBe(owner?.id);
      }

      const scrollView = screen.UNSAFE_getByType(ScrollView);
      expect(StyleSheet.flatten(scrollView.props.style)).toMatchObject({
        marginBottom: 48,
      });
      expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled');
      // Keep the footer inside the scroll content, so it remains reachable
      // when a short Android window caps the sheet's keyboard expansion.
      const prefix = kind === 'basic' ? 'basic' : 'conditional';
      const contentId = `perps-pro-${prefix}-order-edit-content`;
      const footerId = `perps-pro-${prefix}-order-edit-footer`;
      expect(scrollView.findByProps({ testID: contentId })).toBeTruthy();
      expect(scrollView.findByProps({ testID: footerId })).toBeTruthy();
      expect(
        StyleSheet.flatten(screen.getByTestId(contentId).props.style).height,
      ).toBe(height - 40);
      expect(
        StyleSheet.flatten(screen.getByTestId(footerId).props.style).top,
      ).toBe(height - 40 - 52 - 36);
      hideKeyboard();
      expect(getModalProps().snapPoints).toEqual([height]);
      expect(StyleSheet.flatten(scrollView.props.style).marginBottom).toBe(0);
      expect(getInput('amount').props.value).toBe('20');
      expect(getInput(fields[0])).toBe(firstInput);
    },
  );

  it.each(cases)(
    'pauses $kind avoidance under Review and resumes the same draft',
    ({ kind, height, fields }) => {
      const onReview = jest.fn();
      const view = render(makeEditor(kind, { onReview }));
      const input = getInput(fields[0]);
      fireEvent(input, 'focus');
      fireEvent.changeText(input, '120');
      const owner = perpsProKeyboardSession.getSnapshot();
      showKeyboard();
      const prefix = kind === 'basic' ? 'basic' : 'conditional';
      const confirmId = `perps-pro-${prefix}-order-edit-confirm`;
      fireEvent.press(screen.getByTestId(confirmId));
      expect(onReview).toHaveBeenCalledTimes(1);
      view.rerender(makeEditor(kind, { coveredByReview: true, onReview }));
      expect(getModalProps().snapPoints).toEqual([height]);
      expect(listeners.size).toBe(0);
      fireEvent.press(screen.getByTestId(confirmId));
      expect(onReview).toHaveBeenCalledTimes(1);

      view.rerender(makeEditor(kind, { onReview }));
      expect(getModalProps().snapPoints).toEqual([height + 48]);
      expect(getInput(fields[0])).toBe(input);
      expect(getInput(fields[0]).props.value).toBe('120');
      expect(perpsProKeyboardSession.getSnapshot()?.id).toBe(owner?.id);
      view.rerender(makeEditor(kind, { visible: false, onReview }));
      expect(getModalProps().snapPoints).toEqual([height]);
      expect(listeners.size).toBe(0);
      view.unmount();
      expect(perpsProKeyboardSession.getSnapshot()).toBeNull();
    },
  );

  it('does not reserve space for a foreign input or register the readonly market price', () => {
    render(makeEditor('conditionalMarket'));
    const marketField = screen.getByTestId(
      'perps-pro-conditional-order-edit-market',
    );
    expect(marketField.props.onFocus).toBeUndefined();
    showKeyboard();
    expect(getModalProps().snapPoints).toEqual([620]);
    fireEvent(getInput('triggerPrice'), 'focus');
    const ownInput = perpsProKeyboardSession.getSnapshot()!;
    expect(getModalProps().snapPoints).toEqual([668]);
    act(() => {
      perpsProKeyboardSession.focus({
        ...ownInput,
        id: 'foreign',
        sheetId: 'other-sheet',
      });
    });
    expect(getModalProps().snapPoints).toEqual([620]);
    expect(
      StyleSheet.flatten(screen.UNSAFE_getByType(ScrollView).props.style)
        .marginBottom,
    ).toBe(0);
  });
});

describe('Perps Pro open order edit sheets', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(
    (['light', 'dark'] as const).flatMap(mode =>
      (['basic', 'conditionalMarket', 'conditionalLimit'] as const).flatMap(
        kind =>
          [false, true].map(confirmation => ({ mode, kind, confirmation })),
      ),
    ),
  )(
    'renders the $mode $kind background with confirmation=$confirmation',
    ({ mode, kind, confirmation }) => {
      mockThemeMode = mode;
      const editor =
        kind === 'basic'
          ? basicEditor
          : kind === 'conditionalLimit'
          ? {
              ...conditionalEditor,
              order: {
                ...conditionalEditor.order,
                editKind: 'triggerLimit' as const,
                executionPriceKind: 'limit' as const,
                orderType: 'Take Profit Limit',
              },
            }
          : conditionalEditor;
      const review = {
        category: editor.category,
        command: {
          replacement: {
            baseSize: '0.4',
            limitPrice: '110',
            triggerPrice: '112',
          },
        },
      } as PerpsProOpenOrderEditReviewState;
      render(
        confirmation ? (
          <PerpsProOpenOrderEditConfirmationSheet
            editor={editor}
            review={review}
            onClose={jest.fn()}
            onConfirm={jest.fn()}
            onToggleSkipConfirmation={jest.fn()}
            pending={false}
            skipConfirmation={false}
          />
        ) : editor.category === 'basic' ? (
          <PerpsProBasicOrderEditSheet
            coveredByReview={false}
            editor={editor}
            onClose={jest.fn()}
            onReview={jest.fn()}
            visible
          />
        ) : (
          <PerpsProConditionalOrderEditSheet
            coveredByReview={false}
            editor={editor}
            position={position}
            onClose={jest.fn()}
            onReview={jest.fn()}
            visible
          />
        ),
      );
      const colors = ThemeColorsTurbo[mode];
      const background = StyleSheet.flatten(
        screen.getByTestId('dialog-background').props.style,
      ).backgroundColor;
      expect(background).toBe(colors['neutral-bg-0']);
      expect(
        StyleSheet.flatten(mockModalProps.mock.calls.at(-1)![0].handleStyle)
          .backgroundColor,
      ).toBe(background);
      const cards = screen
        .UNSAFE_getAllByType(View)
        .map(view => StyleSheet.flatten(view.props.style))
        .filter(style => style?.borderRadius === 12);
      expect(cards).toHaveLength(1);
      expect(cards[0].backgroundColor).toBe(
        colors[mode === 'light' ? 'neutral-bg-1' : 'neutral-bg-3'],
      );
      expect(cards[0].backgroundColor).not.toBe(background);
      if (!confirmation) {
        const fields = screen
          .UNSAFE_getAllByType(View)
          .map(view => StyleSheet.flatten(view.props.style))
          .filter(style => style?.borderRadius === 8);
        expect(fields).toHaveLength(kind === 'basic' ? 2 : 4);
        for (const field of fields) {
          expect(field.backgroundColor).toBe(
            colors[mode === 'light' ? 'neutral-bg-0' : 'neutral-bg-5'],
          );
          expect(field.backgroundColor).not.toBe(cards[0].backgroundColor);
        }
      }
    },
  );

  it('locks the Basic editor to the 444px Figma geometry and remaining sz', () => {
    render(
      <PerpsProBasicOrderEditSheet
        coveredByReview={false}
        editor={basicEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        visible
      />,
    );
    expect(mockModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        android_keyboardInputMode: 'adjustPan',
        enablePanDownToClose: true,
        keyboardBehavior: 'interactive',
        keyboardBlurBehavior: 'restore',
        snapPoints: [444],
      }),
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-basic-order-edit-content').props.style,
      ),
    ).toMatchObject({ height: 404, paddingHorizontal: 12, paddingTop: 8 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-basic-order-edit-footer').props.style,
      ),
    ).toMatchObject({ left: 20, right: 20, top: 316 });
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.amount').props.value,
    ).toBe('50.00');
    const source = screen.getByText('xyz');
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-open-order-edit-source').props.style,
      ),
    ).toEqual({
      alignItems: 'center',
      backgroundColor: 'neutral-bg-5',
      borderCurve: 'continuous',
      borderRadius: 4,
      justifyContent: 'center',
      paddingHorizontal: 4,
      paddingVertical: 1,
    });
    const sourceTextStyle = StyleSheet.flatten(source.props.style);
    expect(sourceTextStyle).toEqual({
      color: 'neutral-foot',
      ...RoundedFontStyles.medium,
      fontSize: 12,
      lineHeight: 16,
    });
    expect(sourceTextStyle.fontVariant).toBeUndefined();
    expect(
      StyleSheet.flatten(
        screen.getByText('page.perps.pro.trade.buyLong').props.style,
      ),
    ).toMatchObject({
      color: 'green-default',
      ...RoundedFontStyles.bold,
      fontSize: 14,
      lineHeight: 18,
    });
    expect(
      screen.getByTestId('perps-pro-open-order-edit-leverage'),
    ).toBeTruthy();
    expect(screen.getByText('page.perps.pro.positions.cross 20x')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByText(/≈/).props.style).paddingLeft,
    ).toBe(12);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-basic-order-edit-amount').props.style,
      ).paddingHorizontal,
    ).toBe(12);
  });

  it('keeps the Basic Bottom Sheet inputs under native cursor ownership', () => {
    render(
      <PerpsProBasicOrderEditSheet
        coveredByReview={false}
        editor={basicEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        visible
      />,
    );
    const priceInput = screen.getByLabelText('page.perps.pro.openOrders.price');

    expect(priceInput.props.selection).toBeUndefined();
    fireEvent(priceInput, 'focus', { nativeEvent: {} });
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.selection,
    ).toBeUndefined();

    fireEvent.changeText(priceInput, '1001');
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.value,
    ).toBe('1001');
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.selection,
    ).toBeUndefined();

    fireEvent.changeText(
      screen.getByLabelText('page.perps.pro.openOrders.price'),
      '0000',
    );
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.value,
    ).toBe('0000');
    fireEvent.changeText(
      screen.getByLabelText('page.perps.pro.openOrders.price'),
      '50000',
    );
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.value,
    ).toBe('50000');

    fireEvent.changeText(
      screen.getByLabelText('page.perps.pro.openOrders.price'),
      '100',
    );
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.value,
    ).toBe('100');
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.selection,
    ).toBeUndefined();
  });

  it('keeps Price independent while reprojecting only an untouched quote Amount', () => {
    render(
      <PerpsProBasicOrderEditSheet
        coveredByReview={false}
        editor={basicEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        visible
      />,
    );

    fireEvent.changeText(
      screen.getByLabelText('page.perps.pro.openOrders.price'),
      '120',
    );
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.amount').props.value,
    ).toBe('60.00');

    fireEvent.changeText(
      screen.getByLabelText('page.perps.pro.openOrders.amount'),
      '55',
    );
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.price').props.value,
    ).toBe('120');
    fireEvent.changeText(
      screen.getByLabelText('page.perps.pro.openOrders.price'),
      '130',
    );
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.amount').props.value,
    ).toBe('55');
  });

  it('locks the Conditional editor to 620px with the exact remaining coverage', () => {
    render(
      <PerpsProConditionalOrderEditSheet
        coveredByReview={false}
        editor={conditionalEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        position={position}
        visible
      />,
    );
    expect(mockModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ snapPoints: [620] }),
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-conditional-order-edit-content').props
          .style,
      ),
    ).toMatchObject({ height: 580, paddingHorizontal: 16, paddingTop: 8 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-conditional-order-edit-footer').props
          .style,
      ),
    ).toMatchObject({ top: 492 });
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.amount').props.value,
    ).toBe('100% (≈50.00)');
    expect(
      StyleSheet.flatten(
        screen.getByText('Take Profit Market / page.perps.pro.openOrders.sell')
          .props.style,
      ),
    ).toMatchObject({
      color: 'red-default',
      ...RoundedFontStyles.bold,
      fontSize: 14,
      lineHeight: 18,
    });
    expect(
      screen.queryByTestId('perps-pro-open-order-edit-leverage'),
    ).toBeNull();
    expect(screen.getByTestId('perps-pro-slider').props.appearance).toBe(
      'order-dialog',
    );
    expect(
      StyleSheet.flatten(
        screen.getByText('page.perps.pro.openOrders.marketPrice').props.style,
      ),
    ).toMatchObject({ color: 'neutral-title-1' });
    fireEvent.press(
      screen.getByLabelText('page.perps.pro.openOrders.estimatedPnl'),
    );
    expect(mockOpenFieldExplanation).toHaveBeenCalledWith('estimatedPnl');
  });

  it('keeps a Conditional draft when the live position changes', () => {
    const { rerender } = render(
      <PerpsProConditionalOrderEditSheet
        coveredByReview={false}
        editor={conditionalEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        position={position}
        visible
      />,
    );
    fireEvent.changeText(
      screen.getByLabelText('page.perps.pro.openOrders.triggerPrice'),
      '115',
    );
    const amountInput = screen.getByLabelText(
      'page.perps.pro.openOrders.amount',
    );
    fireEvent(amountInput, 'focus');
    fireEvent.changeText(amountInput, '20');

    rerender(
      <PerpsProConditionalOrderEditSheet
        coveredByReview={false}
        editor={conditionalEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        position={{ ...position, baseSize: '0.8' }}
        visible
      />,
    );

    expect(
      screen.getByLabelText('page.perps.pro.openOrders.triggerPrice').props
        .value,
    ).toBe('115');
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.amount').props.value,
    ).toBe('20');
  });

  it('locks Confirm immediately during review construction without dimming or replacing the Conditional slider', () => {
    render(
      <PerpsProConditionalOrderEditSheet
        coveredByReview={false}
        editor={conditionalEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        position={position}
        reviewRequesting
        visible
      />,
    );

    expect(
      mockModalProps.mock.calls.at(-1)![0].backdropComponent({}).props
        .pressBehavior,
    ).toBe('none');
    expect(mockModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        backdropComponent: expect.any(Function),
        enablePanDownToClose: false,
      }),
    );
    expect(
      screen.getByTestId('perps-pro-conditional-order-edit-confirm').props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.getByTestId('perps-pro-slider').props).toMatchObject({
      dimWhenDisabled: false,
      disabled: true,
      value: 100,
    });
    expect(
      screen.getByLabelText('page.perps.pro.openOrders.triggerPrice').props
        .value,
    ).toBe('110');
  });

  it('renders Conditional Limit with editable Trigger and Limit prices', () => {
    const onReview = jest.fn();
    render(
      <PerpsProConditionalOrderEditSheet
        coveredByReview={false}
        editor={{
          ...conditionalEditor,
          order: order({
            ...conditionalEditor.order,
            editKind: 'triggerLimit',
            executionPrice: '105',
            executionPriceKind: 'limit',
            limitPrice: '105',
            orderType: 'Take Profit Limit',
          }),
        }}
        onClose={jest.fn()}
        onReview={onReview}
        position={null}
        visible
      />,
    );

    expect(
      screen.getByLabelText('page.perps.pro.openOrders.triggerPrice').props
        .value,
    ).toBe('110');
    const limitInput = screen.getByLabelText(
      'page.perps.pro.openOrders.limitPrice',
    );
    expect(limitInput.props.value).toBe('105');
    fireEvent.changeText(limitInput, '106');
    fireEvent.press(
      screen.getByTestId('perps-pro-conditional-order-edit-confirm'),
    );
    expect(onReview).toHaveBeenCalledWith({
      baseSize: '0.5',
      limitPrice: '106',
      triggerPrice: '110',
    });
    expect(screen.getAllByText('--')).toHaveLength(3);
  });

  it.each([false, true])(
    'covers the editor with a 372px Basic confirmation and Pro checkbox (checked=%s)',
    skipConfirmation => {
      const onToggle = jest.fn();
      const review = {
        category: 'basic',
        command: {
          account: basicEditor.account,
          coin: 'BTC',
          dexId: '',
          expected: {
            limitPrice: '100',
            reduceOnly: false,
            remainingSize: '0.5',
            side: 'buy',
            tif: 'Gtc',
          },
          marketKey: 'hyperliquid::BTC',
          oid: 1,
          replacement: { baseSize: '0.4', limitPrice: '110' },
          type: 'modifyOpenOrder',
        },
      } as PerpsProOpenOrderEditReviewState;
      const { rerender } = render(
        <PerpsProOpenOrderEditConfirmationSheet
          editor={basicEditor}
          onClose={jest.fn()}
          onConfirm={jest.fn()}
          onToggleSkipConfirmation={onToggle}
          pending={false}
          review={review}
          skipConfirmation={skipConfirmation}
        />,
      );
      expect(
        screen.getByText('page.perps.pro.positions.cross 20x'),
      ).toBeTruthy();
      expect(
        StyleSheet.flatten(screen.getByRole('checkbox').props.style),
      ).toMatchObject({
        justifyContent: 'center',
        marginTop: 24,
        minHeight: 20,
      });
      expect(mockModalProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ snapPoints: [372] }),
      );
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-open-order-edit-confirmation-content')
            .props.style,
        ),
      ).toMatchObject({ height: 332, paddingHorizontal: 16, paddingTop: 8 });
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-open-order-edit-confirmation-footer')
            .props.style,
        ),
      ).toMatchObject({ paddingTop: 12, paddingBottom: 36 });
      expect(
        StyleSheet.flatten(
          screen.getByText('page.perps.pro.trade.buyLong').props.style,
        ),
      ).toMatchObject({ color: 'green-default', ...RoundedFontStyles.bold });
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox.props.accessibilityState).toMatchObject({
        checked: skipConfirmation,
      });
      expect(screen.UNSAFE_getByType(PerpsProCheckboxIcon).props).toMatchObject(
        {
          checked: skipConfirmation,
          checkColor: 'neutral-InvertHighlight',
        },
      );
      fireEvent.press(checkbox);
      expect(onToggle).toHaveBeenCalledTimes(1);
      rerender(
        <PerpsProOpenOrderEditConfirmationSheet
          editor={basicEditor}
          onClose={jest.fn()}
          onConfirm={jest.fn()}
          onToggleSkipConfirmation={onToggle}
          pending
          review={review}
          skipConfirmation={skipConfirmation}
        />,
      );
      fireEvent.press(screen.getByRole('checkbox'));
      expect(onToggle).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps the root sheet mounted and non-dismissible under the 380px Conditional confirmation', () => {
    const { unmount } = render(
      <PerpsProConditionalOrderEditSheet
        coveredByReview
        editor={conditionalEditor}
        onClose={jest.fn()}
        onReview={jest.fn()}
        position={position}
        visible
      />,
    );
    expect(
      mockModalProps.mock.calls.at(-1)![0].backdropComponent({}).props
        .pressBehavior,
    ).toBe('none');
    expect(mockModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        backdropComponent: expect.any(Function),
        enablePanDownToClose: false,
        snapPoints: [620],
      }),
    );
    expect(
      screen.getByTestId('perps-pro-conditional-order-edit-confirm').props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.getByTestId('perps-pro-slider').props).toMatchObject({
      dimWhenDisabled: false,
      disabled: true,
    });
    unmount();

    const review = {
      category: 'conditional',
      command: {
        account: conditionalEditor.account,
        coin: 'BTC',
        dexId: '',
        expected: {},
        marketKey: 'hyperliquid::BTC',
        oid: 2,
        replacement: {
          baseSize: '0.4',
          limitPrice: '103.04',
          orderType: {
            trigger: { isMarket: true, tpsl: 'tp', triggerPx: '112' },
          },
          triggerPrice: '112',
        },
        type: 'modifyOpenOrder',
      },
      referencePrice: '100',
    } as PerpsProOpenOrderEditReviewState;
    render(
      <PerpsProOpenOrderEditConfirmationSheet
        editor={conditionalEditor}
        onClose={jest.fn()}
        onConfirm={jest.fn()}
        onToggleSkipConfirmation={jest.fn()}
        pending={false}
        review={review}
        skipConfirmation={false}
      />,
    );
    expect(mockModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ snapPoints: [380] }),
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-open-order-edit-confirmation-footer')
          .props.style,
      ),
    ).toMatchObject({ paddingTop: 12, paddingBottom: 36 });
    expect(
      StyleSheet.flatten(
        screen.getByText('Take Profit Market / page.perps.pro.openOrders.sell')
          .props.style,
      ),
    ).toMatchObject({ color: 'red-default', ...RoundedFontStyles.bold });
  });
});

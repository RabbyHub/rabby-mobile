import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import React from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  StyleSheet,
  UIManager,
} from 'react-native';
import { perpsProKeyboardSession } from '../common/perpsProKeyboardSession';
import { ThemeColorsTurbo } from '@/constant/theme';

let mockAndroid = false;
let mockThemeMode: 'light' | 'dark' | undefined;
jest.mock('@/assets2024/icons/perps/PerpsProTpSlAdd.svg', () => {
  const ReactModule = require('react');
  const { View: NativeView } = require('react-native');
  return (props: object) => ReactModule.createElement(NativeView, props);
});
jest.mock('react-native/Libraries/ReactNative/UIManager', () => ({
  __esModule: true,
  default: {
    ...require('react-native/jest/mocks/UIManager').default,
    measureInWindow: jest.fn(),
  },
}));
jest.mock('@/core/apis/autoLock', () => ({ uiRefreshTimeout: jest.fn() }));
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('react-native-gesture-handler', () => ({
  State: { ACTIVE: 4 },
}));
jest.mock('@/core/native/utils', () => ({
  get IS_ANDROID() {
    return mockAndroid;
  },
}));

const mockBottomSheetProps = jest.fn();
const mockDismiss = jest.fn();
const mockSheetRegistration = jest.fn();
const mockFormProps = jest.fn();
const mockHeaderProps = jest.fn();
const mockOpenFieldExplanation = jest.fn();
const mockScrollToEnd = jest.fn();
const mockScrollTo = jest.fn();
const mockSnapToIndex = jest.fn();
const mockKeyboardListeners = new Map<string, () => void>();
let mockAnimationFrameCallback: FrameRequestCallback | null = null;
let mockNextFormInstanceId = 0;
const mockNativeGate = {
  animatedAnimationState: { value: { status: 2 } },
  animatedScrollableStatus: { value: 1 },
  animatedPosition: { value: 94 },
  animatedKeyboardState: { value: { status: 2 } },
  animatedLayoutState: { value: { handleHeight: 40 } },
};
let mockViewportHeight = 757;
let mockContentHeight = 800;
let mockContentTop = 100;
let mockAnimatedReactions: Array<{
  prepare: () => unknown;
  react: (value: any) => void;
}> = [];

jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  return {
    default: { View: require('react-native').View },
    __esModule: true,
    useAnimatedStyle: (fn: () => unknown) => fn(),
    runOnJS: (callback: (...args: unknown[]) => unknown) => callback,
    useAnimatedReaction: (
      prepare: () => unknown,
      react: (value: any) => void,
    ) => {
      mockAnimatedReactions.push({ prepare, react });
    },
    makeMutable: (initial: unknown) => {
      const mutable = { value: initial } as {
        value: unknown;
        get: () => unknown;
        set: (next: unknown) => void;
        modify: (mutator: (current: unknown) => unknown) => void;
      };
      mutable.get = () => mutable.value;
      mutable.set = next => {
        mutable.value = next;
      };
      mutable.modify = mutator => {
        mutable.value = mutator(mutable.value);
      };
      return mutable;
    },
    useSharedValue: (value: unknown) => ReactModule.useRef({ value }).current,
    useAnimatedRef: () => ReactModule.useRef(null),
  };
});

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({
    fontScale: 1,
    height: 852,
    scale: 3,
    width: 393,
  }),
}));

jest.mock('@/components/AutoLockView', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return ({ children }: any) => ReactModule.createElement(View, null, children);
});

jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      ({ children, ...props }: any, ref: React.Ref<unknown>) => {
        mockBottomSheetProps(props);
        ReactModule.useImperativeHandle(ref, () => ({
          close: jest.fn(),
          dismiss: mockDismiss,
          snapToIndex: mockSnapToIndex,
          present: jest.fn(),
        }));
        return ReactModule.createElement(
          View,
          null,
          ReactModule.createElement(props.backgroundComponent, {
            style: props.backgroundStyle,
            testID: 'tpsl-background',
          }),
          props.backdropComponent
            ? ReactModule.createElement(props.backdropComponent, {
                animatedIndex: { value: 0 },
                animatedPosition: { value: 0 },
              })
            : null,
          children,
        );
      },
    ),
  };
});

jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    BottomSheetBackdrop: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'tpsl-backdrop',
      }),
    ANIMATION_STATUS: { STOPPED: 2 },
    SCROLLABLE_STATUS: { UNLOCKED: 1 },
    KEYBOARD_STATUS: { HIDDEN: 2 },
    useBottomSheetInternal: () => ({
      ...mockNativeGate,
      animatedSheetHeight: {
        value: mockBottomSheetProps.mock.lastCall?.[0].snapPoints[0],
      },
      animatedDetentsState: { value: { detents: [94] } },
    }),
    BottomSheetScrollView: ReactModule.forwardRef(
      ({ children, ...props }: any, ref: React.Ref<unknown>) => {
        ReactModule.useImperativeHandle(ref, () => ({
          scrollToEnd: mockScrollToEnd,
          scrollTo: mockScrollTo,
          getScrollableNode: () => 1001,
          getInnerViewNode: () => 1002,
        }));

        return ReactModule.createElement(
          View,
          { ...props, testID: 'tpsl-scroll' },
          children,
        );
      },
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 34, left: 0, right: 0, top: 47 }),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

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

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { percent?: string }) =>
      values?.percent
        ? `${values.percent} Position Size`
        : {
            'global.cancel': 'Cancel',
            'global.addButton': 'Add',
            'page.perps.pro.marketSelector.all': 'All',
            'page.perps.pro.positionTpsl.addButton': 'Add TP/SL',
            'page.perps.pro.positionTpsl.addTitle': 'Add TP/SL',
            'page.perps.pro.positionTpsl.estimatedPnlShort': 'Est. PnL',
            'page.perps.pro.positionTpsl.modify': 'Modify',
            'page.perps.pro.positionTpsl.stopLoss': 'Stop Loss',
            'page.perps.pro.positionTpsl.takeProfit': 'Take Profit',
            'page.perps.pro.positionTpsl.triggerPrice': 'Trigger Price',
            'page.perps.pro.positionTpsl.unfilledAmount': 'Unfilled Amt',
            'page.perps.pro.positions.market': 'Market',
            'page.perps.pro.positions.positionTpsl': 'Position TP/SL',
            'page.perps.pro.positions.price': 'Price',
            'page.perps.pro.positions.tpsl': 'TP/SL',
            'page.perps.pro.positionTpsl.positionSizeCoverage': 'Position Size',
          }[key] || key,
  }),
}));

jest.mock('../../scene/usePerpsProPositionMark', () => ({
  usePerpsProPositionMark: () => ({ markPrice: '120' }),
}));

jest.mock('./PerpsProPositionTpSlHeader', () => ({
  PerpsProPositionTpSlHeader: (props: object) => {
    mockHeaderProps(props);
    return null;
  },
  PerpsProPositionTpSlPageHeader: ({ onBack, title }: any) => {
    const ReactModule = require('react');
    const { Pressable, Text } = require('react-native');
    return ReactModule.createElement(
      Pressable,
      { onPress: onBack, testID: 'perps-pro-position-tpsl-back' },
      ReactModule.createElement(Text, null, title),
    );
  },
}));

jest.mock('../common/perpsProSheetNavigationRegistry', () => ({
  usePerpsProSheetNavigationRegistration: (...args: any[]) =>
    mockSheetRegistration(...args),
}));
jest.mock('../common/PerpsProFieldExplanationContext', () => ({
  usePerpsProFieldExplanation: () => mockOpenFieldExplanation,
}));

jest.mock('./PerpsProPositionTpSlForm', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProPositionTpSlForm: (props: any) => {
      const [instanceId] = ReactModule.useState(() => ++mockNextFormInstanceId);
      const sheetId = ReactModule.useContext(
        require('../common/PerpsProKeyboardSheetContext')
          .PerpsProKeyboardSheetContext,
      );
      mockFormProps({ ...props, instanceId, sheetId });
      return ReactModule.createElement(View, {
        testID: `tpsl-form-${props.mode}`,
      });
    },
  };
});

import type { PerpsPositionViewModel } from '../../model/position';
import type { PerpsPositionTpSlOrderViewModel } from '../../model/positionTpSl';
import { PerpsProPositionTpSlOrderList } from './PerpsProPositionTpSlOrderList';
import { PerpsProPositionTpSlSheet } from './PerpsProPositionTpSlSheet';

const order = (
  oid: number,
  triggerPrice: string,
  remainingSize: string,
  scope: PerpsPositionTpSlOrderViewModel['scope'] = 'partial',
): PerpsPositionTpSlOrderViewModel => ({
  execution: 'market',
  key: `${scope}:${oid}`,
  kind: 'takeProfit',
  oid,
  originalSize: remainingSize,
  remainingSize,
  scope,
  side: 'A',
  timestamp: oid,
  triggerPrice,
});

const position: PerpsPositionViewModel = {
  baseSize: '1',
  coin: 'BTC',
  direction: 'long',
  entryPrice: '100',
  key: 'BTC',
  leverage: 10,
  liquidationPrice: '80',
  margin: '10',
  marginMode: 'cross',
  marginRatio: null,
  maxLeverage: 50,
  pnl: '0',
  quoteSize: '100',
  roiRatio: '0',
  tpslOrders: [order(1, '110', '0.7'), order(2, '120', '0.8')],
};

const market = {
  displayBase: 'BTC',
  displayPair: 'BTCUSDC',
  markPrice: '100',
  pxDecimals: 2,
  quoteAsset: 'USDC',
  sourceTag: null,
  szDecimals: 3,
};

describe('PerpsProPositionTpSlSheet', () => {
  it.each(['partial', 'position'] as const)(
    'keeps %s cancel loading local to its OID and retains the list button color',
    scope => {
      const first = order(1, '110', '0.5', scope);
      const second = order(2, '120', '0.5', scope);
      const onCancelOrder = jest.fn();
      const list = (pending: boolean, cancelingOids: number[]) => (
        <PerpsProPositionTpSlOrderList
          scope={scope}
          amountUnit="base"
          cancelingOids={cancelingOids}
          markPrice="100"
          market={market}
          onAdd={jest.fn()}
          onCancelOrder={onCancelOrder}
          onModify={jest.fn()}
          onOpenEstimatedPnlExplanation={jest.fn()}
          pending={pending}
          position={{ ...position, tpslOrders: [first, second] }}
        />
      );
      const view = render(list(true, [2]));
      const cancelButton = (oid: number) =>
        within(
          screen.getByTestId(`perps-pro-position-tpsl-order-${oid}`),
        ).getByRole('button', { name: 'Cancel' });
      expect(cancelButton(1).props.accessibilityState).toMatchObject({
        busy: false,
        disabled: true,
      });
      expect(cancelButton(2).props.accessibilityState).toMatchObject({
        busy: true,
        disabled: true,
      });
      expect(screen.UNSAFE_getAllByType(ActivityIndicator)).toHaveLength(1);
      expect(screen.UNSAFE_getByType(ActivityIndicator).props.color).toBe(
        'neutral-title-1',
      );
      fireEvent.press(cancelButton(2));
      expect(onCancelOrder).not.toHaveBeenCalled();
      view.rerender(list(false, []));
      expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
      fireEvent.press(cancelButton(2));
      expect(onCancelOrder).toHaveBeenCalledWith(second);
    },
  );

  it.each(['partial', 'position'] as const)(
    'colors %s list PNL by profit with its own size source',
    scope => {
      for (const direction of ['long', 'short'] as const) {
        for (const kind of ['takeProfit', 'stopLoss'] as const) {
          for (const [triggerPrice, expected, color] of [
            [direction === 'long' ? '110' : '90', '+5.00', 'green-default'],
            [direction === 'long' ? '90' : '110', '-5.00', 'red-default'],
            ['100', '0.00', 'neutral-title-1'],
            ['', '-', 'neutral-title-1'],
          ]) {
            const item = {
              ...order(
                7,
                triggerPrice!,
                scope === 'position' ? '0' : '0.5',
                scope,
              ),
              kind,
            };
            const view = render(
              <PerpsProPositionTpSlOrderList
                scope={scope}
                amountUnit="base"
                cancelingOids={[]}
                markPrice="120"
                market={market}
                onAdd={jest.fn()}
                onCancelOrder={jest.fn()}
                onModify={jest.fn()}
                onOpenEstimatedPnlExplanation={jest.fn()}
                pending={false}
                position={{
                  ...position,
                  direction,
                  baseSize: scope === 'position' ? '0.5' : '2',
                  tpslOrders: [item],
                }}
              />,
            );
            const row = screen.getByTestId('perps-pro-position-tpsl-order-7');
            const values = within(row).getAllByText(expected!);
            expect(
              values.some(
                value => StyleSheet.flatten(value.props.style).color === color,
              ),
            ).toBe(true);
            view.unmount();
          }
        }
      }
    },
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockAndroid = false;
    mockThemeMode = undefined;
    mockAnimatedReactions = [];
    mockNextFormInstanceId = 0;
    mockViewportHeight = 757;
    mockContentHeight = 800;
    mockContentTop = 100;
    mockNativeGate.animatedAnimationState.value.status = 2;
    mockNativeGate.animatedScrollableStatus.value = 1;
    mockNativeGate.animatedPosition.value = 94;
    mockNativeGate.animatedKeyboardState.value.status = 2;
    jest
      .spyOn(UIManager, 'measureInWindow')
      .mockImplementation((node, callback) => {
        callback(
          0,
          node === 1001 ? 100 : mockContentTop,
          393,
          node === 1001 ? mockViewportHeight : mockContentHeight,
        );
      });
    mockKeyboardListeners.clear();
    mockAnimationFrameCallback = null;
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'ios',
    });
    const keyboardSubscriptions = new Map<string, Set<(event: any) => void>>();
    jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((eventName, listener) => {
        const listeners = keyboardSubscriptions.get(eventName) ?? new Set();
        keyboardSubscriptions.set(eventName, listeners);
        listeners.add(listener);
        mockKeyboardListeners.set(eventName, () => {
          listeners.forEach(callback =>
            callback({ endCoordinates: { height: 300, screenY: 500 } }),
          );
        });
        return {
          remove: jest.fn(() => {
            listeners.delete(listener);
            if (!listeners.size) {
              mockKeyboardListeners.delete(eventName);
            }
          }),
        } as ReturnType<typeof Keyboard.addListener>;
      });
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation(callback => {
      mockAnimationFrameCallback = callback;
      return 1;
    });
    jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(jest.fn());
  });

  it.each(['light', 'dark'] as const)(
    'uses the new %s shell across pages and preserves every interaction lock',
    mode => {
      mockThemeMode = mode;
      const colors = ThemeColorsTurbo[mode];
      const props = {
        amountUnit: 'base' as const,
        cancelingOids: [],
        confirmedCancelledOids: [],
        coveredByReview: false,
        defaultTab: 'partial' as const,
        market,
        onCancelAllOrders: jest.fn(),
        onCancelOrder: jest.fn(),
        onClose: jest.fn(),
        onReview: jest.fn(),
        pending: false,
        position,
        visible: true,
      };
      const view = render(<PerpsProPositionTpSlSheet {...props} />);
      const expectShell = (snap: number, locked = false) => {
        const sheet = mockBottomSheetProps.mock.lastCall?.[0];
        expect(
          StyleSheet.flatten(screen.getByTestId('tpsl-background').props.style),
        ).toMatchObject({
          backgroundColor: colors['neutral-bg-0'],
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
        });
        expect(sheet.style).toMatchObject({
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          overflow: 'hidden',
        });
        expect(sheet.handleStyle).toMatchObject({
          backgroundColor: colors['neutral-bg-0'],
          height: 40,
          paddingTop: 10,
          paddingBottom: 24,
        });
        expect(sheet.handleIndicatorStyle).toMatchObject({
          backgroundColor: colors['neutral-sheet-handle'],
          width: 50,
          height: 6,
          borderRadius: 3,
        });
        expect(sheet.snapPoints).toEqual([snap]);
        expect(sheet.enableDynamicSizing).toBe(false);
        expect(sheet.enablePanDownToClose).toBe(!locked);
        expect(screen.getByTestId('tpsl-backdrop').props).toMatchObject({
          opacity: 0.3,
          pressBehavior: locked ? 'none' : 'close',
          appearsOnIndex: 0,
          disappearsOnIndex: -1,
        });
      };
      expectShell(797);
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-position-tpsl-tabs').props.style,
        ),
      ).toMatchObject({ flexDirection: 'row' });
      fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
      expectShell(797);
      fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-back'));
      fireEvent.press(screen.getAllByText('Modify')[0]!);
      expectShell(622);
      fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-back'));
      fireEvent.press(screen.getByText('Position TP/SL'));
      expectShell(797);
      for (const lock of ['pending', 'coveredByReview', 'reviewRequesting']) {
        view.rerender(
          <PerpsProPositionTpSlSheet {...props} {...{ [lock]: true }} />,
        );
        expectShell(797, true);
        view.rerender(<PerpsProPositionTpSlSheet {...props} />);
        if (lock === 'coveredByReview') {
          fireEvent(
            screen.getByTestId('perps-pro-position-tpsl-page-content'),
            'layout',
            {},
          );
          const observer = mockAnimatedReactions.at(-1)!;
          act(() => observer.react(observer.prepare()));
        }
        expectShell(797);
      }
      fireEvent.press(screen.getByText('TP/SL'));
      view.rerender(
        <PerpsProPositionTpSlSheet
          {...props}
          position={{ ...position, tpslOrders: [] }}
        />,
      );
      expect(screen.getByTestId('tpsl-form-add')).toBeTruthy();
      expectShell(797);
    },
  );

  it('excludes Done from the Android TP/SL viewport without changing the form height or instance', () => {
    mockAndroid = true;
    perpsProKeyboardSession.setEnabled(true);
    perpsProKeyboardSession.setAndroidKeyboardVisible(true);
    const view = render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={{ ...position, tpslOrders: [] }}
        visible
      />,
    );
    const { sheetId, instanceId, minimumHeight } =
      mockFormProps.mock.lastCall?.[0];
    const snapPoints = mockBottomSheetProps.mock.lastCall?.[0].snapPoints;
    act(() => {
      perpsProKeyboardSession.focus({
        id: 'tpsl-amount',
        sheetId,
        minimum: null,
        scrollTrade: false,
        input: {
          blur: jest.fn(),
          isFocused: () => true,
          measureInWindow: jest.fn(),
        },
      });
      jest
        .mocked(Keyboard.addListener)
        .mock.calls.forEach(([event, callback]) => {
          if (event === 'keyboardDidShow') {
            callback({
              endCoordinates: { height: 300, screenY: 500 },
            } as never);
          }
        });
    });
    expect(
      StyleSheet.flatten(screen.getByTestId('tpsl-scroll').props.style),
    ).toMatchObject({ marginBottom: 48 });
    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual(
      snapPoints,
    );
    expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
      sheetId,
      instanceId,
      minimumHeight,
    });
    view.unmount();
    perpsProKeyboardSession.setEnabled(false);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows raw over-100% coverage, Market execution, and long high-to-low order sorting', () => {
    render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    expect(screen.getByText('150.00% Position Size')).toBeTruthy();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-position-tpsl-tabs').props.style,
      ),
    ).toMatchObject({ flexDirection: 'row' });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-position-tpsl-add').props.style,
      ),
    ).toMatchObject({
      borderRadius: 6,
      flexDirection: 'row',
      gap: 4,
      height: 26,
      paddingHorizontal: 6,
    });
    expect(
      StyleSheet.flatten(screen.getByText('Add TP/SL').props.style),
    ).toMatchObject({ fontSize: 12, fontWeight: '700', lineHeight: 16 });
    expect(screen.getAllByText('Market')).toHaveLength(2);
    expect(screen.queryByText(/Last/)).toBeNull();
    expect(mockBottomSheetProps.mock.lastCall?.[0]).toMatchObject({
      android_keyboardInputMode: 'adjustPan',
      keyboardBehavior: 'interactive',
      keyboardBlurBehavior: 'restore',
    });
    expect(
      screen
        .getAllByTestId(/^perps-pro-position-tpsl-order-\d+$/)
        .map(item => item.props.testID),
    ).toEqual([
      'perps-pro-position-tpsl-order-2',
      'perps-pro-position-tpsl-order-1',
    ]);
    fireEvent.press(screen.getAllByLabelText('Est. PnL (USDC)')[0]!);
    expect(mockOpenFieldExplanation).toHaveBeenCalledWith('estimatedPnl');
  });

  const runNativeReactions = () =>
    act(() => {
      mockAnimatedReactions.forEach(reaction =>
        reaction.react(reaction.prepare()),
      );
    });
  const flushScrollFrame = () =>
    act(() => {
      const frame = mockAnimationFrameCallback;
      mockAnimationFrameCallback = null;
      frame?.(0);
    });
  const layoutViewport = (height: number) => {
    mockViewportHeight = height;
    fireEvent(screen.getByTestId('tpsl-scroll'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 393, height } },
    });
  };
  const completeKeyboardSession = () =>
    act(() => {
      mockKeyboardListeners.get('keyboardDidShow')?.();
      mockKeyboardListeners.get('keyboardDidHide')?.();
    });

  it.each(['ios'])(
    'on %s waits for the native gate AND the final viewport, then reveals an overflow once',
    platform => {
      mockAndroid = platform === 'android';
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: platform,
      });
      render(<PerpsProPositionTpSlSheet {...makeSheetProps([])} />);
      const finalHeight =
        mockBottomSheetProps.mock.lastCall![0].snapPoints[0] - 40;
      layoutViewport(finalHeight - 150);
      act(() => mockKeyboardListeners.get('keyboardDidHide')?.());
      runNativeReactions();
      flushScrollFrame();
      expect(UIManager.measureInWindow).not.toHaveBeenCalled();
      completeKeyboardSession();
      mockNativeGate.animatedKeyboardState.value.status = 1;
      runNativeReactions();
      mockNativeGate.animatedKeyboardState.value.status = 2;
      mockNativeGate.animatedScrollableStatus.value = 0;
      runNativeReactions();
      mockNativeGate.animatedScrollableStatus.value = 1;
      mockNativeGate.animatedAnimationState.value.status = 1;
      runNativeReactions();
      mockNativeGate.animatedAnimationState.value.status = 2;
      mockNativeGate.animatedPosition.value = 93;
      runNativeReactions();
      flushScrollFrame();
      expect(UIManager.measureInWindow).not.toHaveBeenCalled();
      mockNativeGate.animatedPosition.value = 94;
      runNativeReactions();
      flushScrollFrame();
      expect(UIManager.measureInWindow).not.toHaveBeenCalled();
      // Sheet at rest is insufficient while its content mask is still animating.
      layoutViewport(finalHeight);
      // A stale onLayout alone must not pass the live native measurement gate.
      mockViewportHeight = finalHeight - 20;
      flushScrollFrame();
      expect(mockScrollToEnd).not.toHaveBeenCalled();
      layoutViewport(finalHeight);
      flushScrollFrame();
      expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
      expect(mockScrollToEnd).toHaveBeenCalledWith({ animated: false });
      act(() => mockKeyboardListeners.get('keyboardDidHide')?.());
      fireEvent(
        screen.getByTestId('tpsl-scroll'),
        'contentSizeChange',
        393,
        800,
      );
      runNativeReactions();
      flushScrollFrame();
      expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
    },
  );

  it('installs the Android UI scroll handler and never starts the late JS restoration', () => {
    mockAndroid = true;
    render(<PerpsProPositionTpSlSheet {...makeSheetProps([])} />);
    const scroll = screen.getByTestId('tpsl-scroll');
    expect(scroll.props.scrollEventsHandlersHook).toBe(
      require('./usePositionTpSlAndroidScrollRestoration')
        .usePositionTpSlAndroidScrollRestoration,
    );
    layoutViewport(mockBottomSheetProps.mock.lastCall![0].snapPoints[0] - 40);
    completeKeyboardSession();
    runNativeReactions();
    flushScrollFrame();
    expect(UIManager.measureInWindow).not.toHaveBeenCalled();
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });

  it.each(['add', 'modify', 'position-modify'] as const)(
    'restores the iOS %s viewport below the fixed header without moving Confirm twice',
    page => {
      const props = {
        ...makeSheetProps([
          ...position.tpslOrders,
          order(3, '110', '0', 'position'),
        ]),
        defaultTab: 'partial' as const,
      };
      render(<PerpsProPositionTpSlSheet {...props} />);
      const scroll = screen.getByTestId('tpsl-scroll');
      if (page === 'add') {
        fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
      } else if (page === 'modify') {
        fireEvent.press(screen.getAllByText('Modify')[0]!);
      } else {
        fireEvent.press(screen.getByText('Position TP/SL'));
        fireEvent.press(screen.getAllByText('Modify')[0]!);
      }
      expect(screen.getByTestId('tpsl-scroll')).toBe(scroll);
      expect(mockFormProps.mock.lastCall?.[0].keyboardReveal).toBeUndefined();
      const height = mockBottomSheetProps.mock.lastCall![0].snapPoints[0];
      const finalHeight = height - 40 - 56;
      // Matching the old full content height is insufficient: the header is fixed.
      layoutViewport(height - 40);
      completeKeyboardSession();
      runNativeReactions();
      flushScrollFrame();
      expect(mockScrollToEnd).not.toHaveBeenCalled();
      layoutViewport(finalHeight);
      flushScrollFrame();
      expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
      expect(mockScrollToEnd).toHaveBeenCalledWith({ animated: false });
      runNativeReactions();
      flushScrollFrame();
      expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['add', 'modify', 'position-modify'] as const)(
    'connects Android %s feedback to the existing keyboard scroll owner',
    page => {
      mockAndroid = true;
      render(
        <PerpsProPositionTpSlSheet
          {...makeSheetProps([
            ...position.tpslOrders,
            order(3, '110', '0', 'position'),
          ])}
          defaultTab="partial"
        />,
      );
      if (page === 'add') {
        fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
      } else if (page === 'modify') {
        fireEvent.press(screen.getAllByText('Modify')[0]!);
      } else {
        fireEvent.press(screen.getByText('Position TP/SL'));
        fireEvent.press(screen.getAllByText('Modify')[0]!);
      }
      expect(mockFormProps.mock.lastCall?.[0].keyboardReveal).toEqual({
        registerInput: expect.any(Function),
        onLayout: expect.any(Function),
      });
    },
  );

  it.each([
    ['content fits', 757, 100],
    ['overflow is already scrolled to the bottom', 800, 57],
  ])('does not scroll when %s', (_label, height, top) => {
    render(<PerpsProPositionTpSlSheet {...makeSheetProps([])} />);
    mockContentHeight = height as number;
    mockContentTop = top as number;
    layoutViewport(757);
    completeKeyboardSession();
    runNativeReactions();
    flushScrollFrame();
    expect(UIManager.measureInWindow).toHaveBeenCalledTimes(2);
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });

  it.each([
    'reopen',
    'review',
    'hidden',
    'drag',
    'touch',
    'page',
    'layout',
    'native-lock',
    'content',
    'unmount',
  ])('rejects a late native measurement after %s', action => {
    const props = makeSheetProps([]);
    const view = render(<PerpsProPositionTpSlSheet {...props} />);
    layoutViewport(757);
    completeKeyboardSession();
    runNativeReactions();
    let finishContent:
      | Parameters<typeof UIManager.measureInWindow>[1]
      | undefined;
    jest
      .spyOn(UIManager, 'measureInWindow')
      .mockImplementation((node, callback) => {
        if (node === 1001) {
          callback(0, 100, 393, 757);
        } else {
          finishContent = callback;
        }
      });
    flushScrollFrame();
    expect(finishContent).toBeDefined();
    if (action === 'reopen') {
      act(() => mockKeyboardListeners.get('keyboardDidShow')?.());
    }
    if (action === 'review') {
      view.rerender(<PerpsProPositionTpSlSheet {...props} coveredByReview />);
    }
    if (action === 'hidden') {
      view.rerender(<PerpsProPositionTpSlSheet {...props} visible={false} />);
    }
    if (action === 'drag') {
      fireEvent(screen.getByTestId('tpsl-scroll'), 'scrollBeginDrag');
    }
    if (action === 'page') {
      fireEvent.press(screen.getByText('TP/SL'));
    }
    if (action === 'touch') {
      fireEvent(screen.getByTestId('tpsl-scroll'), 'touchStart');
    }
    if (action === 'layout') {
      layoutViewport(680);
    }
    if (action === 'content') {
      fireEvent(
        screen.getByTestId('tpsl-scroll'),
        'contentSizeChange',
        393,
        850,
      );
    }
    if (action === 'native-lock') {
      mockNativeGate.animatedScrollableStatus.value = 0;
      runNativeReactions();
    }
    if (action === 'unmount') {
      view.unmount();
    }
    act(() => finishContent?.(0, 100, 393, 800));
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });
  it('keeps the right-aligned Unfilled column single-line so long content extends left', () => {
    render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    const label = screen.getByTestId(
      'perps-pro-position-tpsl-order-2-unfilled-label',
    );
    const value = screen.getByTestId(
      'perps-pro-position-tpsl-order-2-unfilled-value',
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-position-tpsl-order-2-unfilled').props
          .style,
      ),
    ).toMatchObject({
      flex: 1,
      flexDirection: 'row',
      height: 40,
      minWidth: 0,
      overflow: 'visible',
      position: 'relative',
    });
    expect(label.props.children).toBe('Unfilled Amt (BTC)');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.ellipsizeMode).toBeUndefined();
    expect(value.props.children).toBe('0.800(80.00%)');
    expect(value.props.numberOfLines).toBe(1);
    expect(value.props.adjustsFontSizeToFit).toBeUndefined();
    expect(value.props.ellipsizeMode).toBeUndefined();
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({
      flexShrink: 0,
      position: 'absolute',
      right: 0,
      textAlign: 'right',
      top: 0,
    });
    expect(StyleSheet.flatten(value.props.style).left).toBeUndefined();
    expect(StyleSheet.flatten(value.props.style)).toMatchObject({
      flexShrink: 0,
      position: 'absolute',
      right: 0,
      textAlign: 'right',
      top: 22,
    });
  });

  it('converts Unfilled Amt with Mark when the position unit is quote', () => {
    render(
      <PerpsProPositionTpSlSheet
        amountUnit="quote"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    expect(screen.getByText('96.00(80.00%)')).toBeTruthy();
    expect(screen.getByText('84.00(70.00%)')).toBeTruthy();
    expect(screen.queryByText('80.00(80.00%)')).toBeNull();
  });

  it('routes Add and Position tabs without creating a second sheet', () => {
    render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
    expect(screen.getByTestId('tpsl-form-add')).toBeTruthy();
    expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
      minimumHeight: 553,
      presentation: 'subpage',
    });
    expect(screen.getByText('TP/SL')).toBeTruthy();
    expect(screen.queryByText('Position TP/SL')).toBeNull();
    expect(mockSheetRegistration.mock.lastCall?.[0]).toMatchObject({
      active: true,
      dismissible: true,
      edgeDismissible: true,
    });
    act(() => mockSheetRegistration.mock.lastCall?.[0].dismiss());
    expect(mockDismiss).not.toHaveBeenCalled();
    expect(screen.getByText('Position TP/SL')).toBeTruthy();
    act(() => mockSheetRegistration.mock.lastCall?.[0].dismiss());
    expect(mockDismiss).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
    fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-back'));
    fireEvent.press(screen.getByText('Position TP/SL'));
    expect(screen.getByTestId('tpsl-form-position')).toBeTruthy();
    expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
      minimumHeight: 501,
      presentation: 'tab',
    });
  });

  it('keeps the Position form and displayed order stable through review replacement refreshes', () => {
    const initialPositionOrder = order(10, '110', '1', 'position');
    const refreshedPositionOrder = order(11, '112', '1', 'position');
    const baseProps = {
      amountUnit: 'base' as const,
      cancelingOids: [],
      confirmedCancelledOids: [],
      defaultTab: 'position' as const,
      market,
      onCancelAllOrders: jest.fn(),
      onCancelOrder: jest.fn(),
      onClose: jest.fn(),
      onReview: jest.fn(),
      visible: true,
    };
    const { rerender } = render(
      <PerpsProPositionTpSlSheet
        {...baseProps}
        coveredByReview={false}
        pending={false}
        position={{ ...position, tpslOrders: [initialPositionOrder] }}
      />,
    );
    fireEvent.press(screen.getByText('Modify'));
    const initialInstanceId = mockFormProps.mock.lastCall?.[0].instanceId;

    rerender(
      <PerpsProPositionTpSlSheet
        {...baseProps}
        coveredByReview={false}
        pending={false}
        position={{ ...position, tpslOrders: [] }}
        reviewRequesting
      />,
    );
    expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
      instanceId: initialInstanceId,
      pending: true,
      position: expect.objectContaining({
        tpslOrders: [initialPositionOrder],
      }),
    });

    rerender(
      <PerpsProPositionTpSlSheet
        {...baseProps}
        coveredByReview
        pending
        position={{ ...position, tpslOrders: [refreshedPositionOrder] }}
        submissionPending
      />,
    );
    expect(mockFormProps.mock.lastCall?.[0].instanceId).toBe(initialInstanceId);
    expect(mockFormProps.mock.lastCall?.[0].position.tpslOrders).toEqual([
      initialPositionOrder,
    ]);

    rerender(
      <PerpsProPositionTpSlSheet
        {...baseProps}
        coveredByReview={false}
        pending={false}
        position={{ ...position, tpslOrders: [refreshedPositionOrder] }}
      />,
    );
    // Live order changes now reset only the affected leg inside the form.
    expect(mockFormProps.mock.lastCall?.[0].instanceId).toBe(initialInstanceId);
    expect(mockFormProps.mock.lastCall?.[0].position.tpslOrders).toEqual([
      refreshedPositionOrder,
    ]);
  });

  it('keeps direct cancellation on live Position order presentation', () => {
    const initialPositionOrder = order(10, '110', '1', 'position');
    const baseProps = {
      amountUnit: 'base' as const,
      cancelingOids: [10],
      confirmedCancelledOids: [],
      coveredByReview: false,
      defaultTab: 'position' as const,
      market,
      onCancelAllOrders: jest.fn(),
      onCancelOrder: jest.fn(),
      onClose: jest.fn(),
      onReview: jest.fn(),
      pending: false,
      visible: true,
    };
    const { rerender } = render(
      <PerpsProPositionTpSlSheet
        {...baseProps}
        position={{ ...position, tpslOrders: [initialPositionOrder] }}
      />,
    );

    rerender(
      <PerpsProPositionTpSlSheet
        {...baseProps}
        pending
        position={{ ...position, tpslOrders: [] }}
      />,
    );

    expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
      pending: true,
      position: expect.objectContaining({ tpslOrders: [] }),
    });
  });

  it('returns a successful Add or Modify settlement to the refreshed root list', () => {
    const { rerender } = render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
    expect(screen.getByTestId('tpsl-form-add')).toBeTruthy();

    rerender(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={{
          ...position,
          tpslOrders: [...position.tpslOrders, order(3, '130', '0.25')],
        }}
        settlement={{ revision: 1, scope: 'partial' }}
        visible
      />,
    );

    expect(screen.queryByTestId('tpsl-form-add')).toBeNull();
    expect(screen.getByTestId('perps-pro-position-tpsl-order-3')).toBeTruthy();
    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
  });

  it('keeps main pages equally tall and removes a confirmed canceled item in-place', () => {
    const { rerender } = render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
    expect(screen.getByTestId('perps-pro-position-tpsl-order-1')).toBeTruthy();

    rerender(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[1]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    expect(screen.queryByTestId('perps-pro-position-tpsl-order-1')).toBeNull();
    expect(screen.getByTestId('perps-pro-position-tpsl-order-2')).toBeTruthy();

    fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
  });

  it('renders the 797px inline form and full position header when the TP/SL tab has no partial orders', () => {
    render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={{ ...position, tpslOrders: [] }}
        visible
      />,
    );

    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
    expect(mockHeaderProps.mock.lastCall?.[0]).toMatchObject({
      variant: 'empty',
    });
    expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
      minimumHeight: 501,
      mode: 'add',
      presentation: 'inline-empty',
    });
    expect(screen.queryByTestId('perps-pro-position-tpsl-add')).toBeNull();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-position-tpsl-tabs').props.style,
      ),
    ).toMatchObject({ flexDirection: 'row' });
  });

  it('switches from the list to the inline form after the final confirmed cancellation', () => {
    const { rerender } = render(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    rerender(
      <PerpsProPositionTpSlSheet
        amountUnit="base"
        cancelingOids={[]}
        confirmedCancelledOids={[1, 2]}
        coveredByReview={false}
        defaultTab="partial"
        market={market}
        onCancelAllOrders={jest.fn()}
        onCancelOrder={jest.fn()}
        onClose={jest.fn()}
        onReview={jest.fn()}
        pending={false}
        position={position}
        visible
      />,
    );

    expect(screen.queryByTestId('perps-pro-position-tpsl-order-1')).toBeNull();
    expect(screen.queryByTestId('perps-pro-position-tpsl-order-2')).toBeNull();
    expect(screen.getByTestId('tpsl-form-add')).toBeTruthy();
    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
  });
  const makeSheetProps = (tpslOrders = position.tpslOrders) => ({
    amountUnit: 'base' as const,
    cancelingOids: [],
    confirmedCancelledOids: [],
    coveredByReview: false,
    defaultTab: 'position' as const,
    market,
    onCancelAllOrders: jest.fn(),
    onCancelOrder: jest.fn(),
    onClose: jest.fn(),
    onReview: jest.fn(),
    pending: false,
    position: { ...position, tpslOrders },
    visible: true,
  });

  it('offers Cancel All only for partial orders and reports their remaining count while canceling', () => {
    const partial = [
      order(1, '110', '0.5', 'partial'),
      order(2, '120', '0.5', 'partial'),
    ];
    const full = order(3, '130', '0', 'position');
    const props = {
      ...makeSheetProps([...partial, full]),
      defaultTab: 'partial' as const,
    };
    const label = 'page.perps.pro.openOrders.cancelAll';
    const view = render(<PerpsProPositionTpSlSheet {...props} />);
    fireEvent.press(screen.getByLabelText(label));
    expect(props.onCancelAllOrders).toHaveBeenCalledWith(partial);
    view.rerender(
      <PerpsProPositionTpSlSheet
        {...props}
        cancelAllOids={[1, 2]}
        cancelingOids={[1, 2]}
        pending
      />,
    );
    expect(
      screen.getByLabelText(`${label} (2)`).props.accessibilityState,
    ).toMatchObject({ busy: true, disabled: true });
    view.rerender(
      <PerpsProPositionTpSlSheet
        {...props}
        position={{ ...props.position, tpslOrders: [partial[1], full] }}
        cancelAllOids={[1, 2]}
        cancelingOids={[1, 2]}
        pending
      />,
    );
    expect(screen.getByLabelText(`${label} (1)`)).toBeTruthy();
    view.rerender(<PerpsProPositionTpSlSheet {...props} />);
    fireEvent.press(screen.getByText('Position TP/SL'));
    expect(screen.queryByLabelText(label)).toBeNull();
    fireEvent.press(screen.getByText('TP/SL'));
    fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-add'));
    expect(screen.queryByLabelText(label)).toBeNull();
  });

  it.each(['takeProfit', 'stopLoss'] as const)(
    'routes missing-leg Add and %s Modify to the same full-position form',
    kind => {
      const existing = {
        ...order(10, kind === 'takeProfit' ? '130' : '90', '0', 'position'),
        kind,
      };
      const input = makeSheetProps([existing]);
      const view = render(<PerpsProPositionTpSlSheet {...input} />);
      expect(mockHeaderProps.mock.lastCall?.[0].title).toBe('Position TP/SL');
      expect(screen.getByText('All')).toBeTruthy();
      expect(screen.queryByTestId('tpsl-form-position')).toBeNull();
      fireEvent.press(screen.getByText('Add'));
      expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
        mode: 'position',
        presentation: 'position-modify',
        initialOrder: null,
        position: input.position,
      });
      expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([616]);
      fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-back'));
      expect(screen.getByText('All')).toBeTruthy();
      fireEvent.press(screen.getByText('Modify'));
      expect(mockFormProps.mock.lastCall?.[0]).toMatchObject({
        mode: 'position',
        presentation: 'position-modify',
        position: input.position,
      });
      view.rerender(<PerpsProPositionTpSlSheet {...input} pending />);
      fireEvent.press(screen.getByTestId('perps-pro-position-tpsl-back'));
      expect(screen.getByTestId('tpsl-form-position')).toBeTruthy();
      expect(mockDismiss).not.toHaveBeenCalled();
    },
  );

  it('keeps both full-position orders and live Cancel on the list', () => {
    const tp = order(10, '130', '0', 'position');
    const sl = {
      ...order(11, '90', '0', 'position'),
      kind: 'stopLoss' as const,
    };
    const input = makeSheetProps([tp, sl]);
    render(<PerpsProPositionTpSlSheet {...input} />);
    expect(screen.getAllByText('All')).toHaveLength(2);
    expect(screen.queryByText('Add')).toBeNull();
    fireEvent.press(
      within(screen.getByTestId('perps-pro-position-tpsl-order-11')).getByText(
        'Cancel',
      ),
    );
    expect(input.onCancelOrder).toHaveBeenCalledWith(sl);
    fireEvent.press(
      within(screen.getByTestId('perps-pro-position-tpsl-order-10')).getByText(
        'Modify',
      ),
    );
    expect(mockFormProps.mock.lastCall?.[0].position.tpslOrders).toEqual([
      tp,
      sl,
    ]);
  });

  it('retains the duplicate-order form instead of picking a full-position replacement arbitrarily', () => {
    render(
      <PerpsProPositionTpSlSheet
        {...makeSheetProps([
          order(10, '130', '0', 'position'),
          order(11, '140', '0', 'position'),
        ])}
      />,
    );
    expect(screen.getByTestId('tpsl-form-position')).toBeTruthy();
    expect(mockFormProps.mock.lastCall?.[0].position.tpslOrders).toHaveLength(
      2,
    );
    expect(screen.queryByTestId('perps-pro-position-tpsl-order-10')).toBeNull();
  });

  it('keeps Tab and Add outside the one scroll viewport for 100 partial orders', () => {
    const orders = Array.from({ length: 100 }, (_, index) =>
      order(index + 1, String(130 + index), '0.01'),
    );
    render(
      <PerpsProPositionTpSlSheet
        {...makeSheetProps(orders)}
        defaultTab="partial"
      />,
    );
    const scroll = within(screen.getByTestId('tpsl-scroll'));
    expect(scroll.queryByTestId('perps-pro-position-tpsl-tabs')).toBeNull();
    expect(scroll.queryByTestId('perps-pro-position-tpsl-add')).toBeNull();
    expect(
      scroll.getAllByTestId(/^perps-pro-position-tpsl-order-\d+$/),
    ).toHaveLength(100);
    expect(
      scroll.getByTestId('perps-pro-position-tpsl-order-100'),
    ).toBeTruthy();
    fireEvent.press(
      within(scroll.getByTestId('perps-pro-position-tpsl-order-100')).getByText(
        'Modify',
      ),
    );
    expect(mockFormProps.mock.lastCall?.[0].initialOrder.oid).toBe(100);
  });

  it('keeps deterministic form geometry through a keyboard session', () => {
    render(
      <PerpsProPositionTpSlSheet
        {...makeSheetProps([])}
        defaultTab="partial"
      />,
    );
    const original = mockFormProps.mock.lastCall?.[0];
    expect(original.onContentHeightChange).toBeUndefined();
    act(() => mockKeyboardListeners.get('keyboardDidShow')?.());

    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
    expect(mockFormProps.mock.lastCall?.[0].instanceId).toBe(
      original.instanceId,
    );
    act(() => mockKeyboardListeners.get('keyboardDidHide')?.());
    act(() => mockAnimationFrameCallback?.(0));
    expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
    expect(mockFormProps.mock.lastCall?.[0].instanceId).toBe(
      original.instanceId,
    );
  });
  it('keeps one scroll host and discards the old form keyboard restore after returning to the list', () => {
    const props = {
      ...makeSheetProps(position.tpslOrders),
      defaultTab: 'partial' as const,
    };
    render(<PerpsProPositionTpSlSheet {...props} />);
    const scroll = screen.getByTestId('tpsl-scroll');
    fireEvent.press(screen.getAllByText('Modify')[0]!);
    expect(screen.getByTestId('tpsl-scroll')).toBe(scroll);
    act(() => mockKeyboardListeners.get('keyboardDidShow')?.());
    act(() => mockSheetRegistration.mock.lastCall?.[0].dismiss());
    act(() => mockKeyboardListeners.get('keyboardDidHide')?.());
    act(() => mockAnimationFrameCallback?.(0));
    expect(screen.getByTestId('tpsl-scroll')).toBe(scroll);
    expect(mockScrollToEnd).not.toHaveBeenCalled();
    expect(scroll.props.bounces).toBe(false);
    expect(scroll.props.overScrollMode).toBe('never');
    expect(screen.queryByTestId('perps-pro-position-tpsl-top-edge')).toBeNull();
    expect(scroll.props.scrollEventsHandlersHook).toBeUndefined();
  });

  it.each(['ios', 'android'])(
    'on %s waits for confirmation dismissal, keyboard hide, layout and scroll readiness',
    platform => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: platform,
      });
      mockAndroid = platform === 'android';
      const props = {
        ...makeSheetProps(position.tpslOrders),
        defaultTab: 'partial' as const,
      };
      const view = render(<PerpsProPositionTpSlSheet {...props} />);
      fireEvent.press(screen.getAllByText('Modify')[0]!);
      act(() => mockKeyboardListeners.get('keyboardDidShow')?.());
      const settled = { revision: 1, scope: 'partial' as const };
      view.rerender(
        <PerpsProPositionTpSlSheet
          {...props}
          coveredByReview
          settlement={settled}
        />,
      );
      expect(mockFormProps.mock.lastCall?.[0].mode).toBe('modify');
      expect(screen.getByTestId('tpsl-scroll').props.scrollEnabled).toBe(false);
      view.rerender(
        <PerpsProPositionTpSlSheet {...props} settlement={settled} />,
      );
      expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([
        platform === 'android' ? 656 : 622,
      ]);
      act(() => mockKeyboardListeners.get('keyboardDidHide')?.());
      expect(mockBottomSheetProps.mock.lastCall?.[0].snapPoints).toEqual([797]);
      expect(screen.getByTestId('tpsl-scroll').props.scrollEnabled).toBe(false);
      fireEvent(
        screen.getByTestId('perps-pro-position-tpsl-page-content'),
        'layout',
        {},
      );
      expect(mockSnapToIndex).toHaveBeenCalledWith(0);
      expect(screen.getByTestId('tpsl-scroll').props.scrollEnabled).toBe(false);
      const observer = mockAnimatedReactions.at(-1)!;
      act(() => observer.react(observer.prepare()));
      expect(screen.getByTestId('tpsl-scroll').props.scrollEnabled).toBe(true);
      expect(mockBottomSheetProps.mock.lastCall?.[0].enablePanDownToClose).toBe(
        true,
      );
      expect(mockScrollToEnd).not.toHaveBeenCalled();
    },
  );
  it('restores a skipped-confirmation settlement even when the empty main page has not changed size', () => {
    const props = { ...makeSheetProps([]), defaultTab: 'partial' as const };
    const view = render(<PerpsProPositionTpSlSheet {...props} />);
    fireEvent(
      screen.getByTestId('perps-pro-position-tpsl-page-content'),
      'layout',
      {},
    );
    view.rerender(
      <PerpsProPositionTpSlSheet
        {...props}
        settlement={{ revision: 1, scope: 'partial' }}
      />,
    );
    expect(mockSnapToIndex).toHaveBeenCalledWith(0);
    const observer = mockAnimatedReactions.at(-1)!;
    act(() => observer.react(observer.prepare()));
    expect(screen.getByTestId('tpsl-scroll').props.scrollEnabled).toBe(true);
  });

  it('keeps the edited form instance on review cancellation and unlocks it after restoration', () => {
    const props = {
      ...makeSheetProps(position.tpslOrders),
      defaultTab: 'partial' as const,
    };
    const view = render(<PerpsProPositionTpSlSheet {...props} />);
    fireEvent.press(screen.getAllByText('Modify')[0]!);
    const instance = mockFormProps.mock.lastCall?.[0].instanceId;
    fireEvent(
      screen.getByTestId('perps-pro-position-tpsl-page-content'),
      'layout',
      {},
    );
    view.rerender(<PerpsProPositionTpSlSheet {...props} coveredByReview />);
    view.rerender(<PerpsProPositionTpSlSheet {...props} />);
    expect(mockFormProps.mock.lastCall?.[0].instanceId).toBe(instance);
    expect(mockFormProps.mock.lastCall?.[0].pending).toBe(true);
    const observer = mockAnimatedReactions.at(-1)!;
    act(() => observer.react(observer.prepare()));
    expect(mockFormProps.mock.lastCall?.[0].pending).toBe(false);
    expect(mockFormProps.mock.lastCall?.[0].instanceId).toBe(instance);
  });
});

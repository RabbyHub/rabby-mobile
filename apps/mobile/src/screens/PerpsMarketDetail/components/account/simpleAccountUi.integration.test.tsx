import React from 'react';
import {
  act,
  cleanupAsync,
  fireEvent,
  render,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  accountHeaderQuote,
  createAccountHeaderPresentation,
  type AccountHeaderHandle,
} from './model';
import {
  BackHandler,
  Platform,
  TextInput as NativeTextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  BottomSheetModal,
  BottomSheetModalProvider,
  useBottomSheetModalInternal,
} from '@gorhom/bottom-sheet';
import { Portal } from '@gorhom/portal';
import { PerpsGestureSlider } from '@/components/perps/PerpsGestureSlider';
import { Text, TextInput } from '@/components/Typography';
import { CircleSpinnerCC } from '@/components2024/CircleSpinner/CircleSpinnerCC';
import PositionCancel from '@/assets2024/icons/perps/PerpsSimpleAccount/tpsl-cancel.svg';
import {
  GestureDetector,
  PointerType,
  State,
} from 'react-native-gesture-handler';

jest.mock('react-native-reanimated', () => {
  const nativeMock = require('react-native-reanimated/mock');
  return {
    ...nativeMock,
    makeMutable: (value: unknown) => ({ value }),
    // Mirror reactions synchronously on render; frames are not modelled here.
    useAnimatedReaction: (prepare: () => unknown, react: Function) =>
      react(prepare(), null),
    useSharedValue: (value: unknown) => {
      const ref = require('react').useRef(null);
      if (!ref.current) {
        ref.current = nativeMock.useSharedValue(value);
      }
      return ref.current;
    },
  };
});

jest.mock('react-native-localize', () => ({
  getLocales: () => [{ languageCode: 'en', countryCode: 'US', isRTL: false }],
}));
jest.mock('react-native-inappbrowser-reborn', () => ({ InAppBrowser: {} }));
jest.mock('@ledgerhq/react-native-hw-transport-ble', () => ({}));
jest.mock('@react-navigation/native', () => ({
  createNavigationContainerRef: () => ({ current: null, isReady: () => false }),
  useIsFocused: () => true,
}));
jest.mock('@react-navigation/elements', () => ({
  HeaderHeightContext: require('react').createContext(undefined),
}));
jest.mock('@rneui/themed', () => ({
  Text: require('react-native').Text,
  useThemeMode: () => ({ setMode: () => {} }),
  Slider: (props: object) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'native-slider',
    }),
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const actual = jest.requireActual('@gorhom/bottom-sheet');
  // Presentation lifecycle only; position, gestures and keyboard are native.
  class MockSheet extends require('react').Component {
    state = { open: false };
    present() {
      this.setState({ open: true }, () => {
        this.props.onAnimate?.(-1, 0, 0, 0);
        this.props.onChange?.(0, 0, 0);
      });
    }
    dismiss() {
      if (this.state.open) {
        this.setState({ open: false }, () => this.props.onDismiss?.());
      }
    }
    render() {
      return this.state.open ? this.props.children : null;
    }
  }
  return {
    ...require('@gorhom/bottom-sheet/mock'),
    BottomSheetModal: MockSheet,
    BottomSheetModalProvider: actual.BottomSheetModalProvider,
    useBottomSheetModalInternal: actual.useBottomSheetModalInternal,
  };
});

jest.mock('@react-native-firebase/analytics', () => ({
  __esModule: true,
  default: () => ({
    logEvent: jest.fn(),
    setAnalyticsCollectionEnabled: jest.fn(),
  }),
}));
jest.mock(
  '@safe-global/protocol-kit/dist/src/utils/eip-712',
  () => ({
    hashSafeMessage: () => {
      throw new Error('No signing in UI tests');
    },
  }),
  { virtual: true },
);
jest.mock('react-native-permissions', () => ({
  PERMISSIONS: { IOS: {}, ANDROID: {} },
  RESULTS: { GRANTED: 'granted' },
  checkMultiple: jest.fn(),
  requestMultiple: jest.fn(),
}));
jest.mock('@onekeyfe/hd-ble-sdk', () => ({}));
jest.mock('react-native-size-matters', () => ({
  moderateScale: (size: number) => size,
}));
jest.mock(
  'react-native-walkthrough-tooltip',
  () => require('react-native').View,
);
jest.mock(
  '@gorhom/bottom-sheet/src/components/bottomSheetBackdrop/constants',
  () =>
    require('@gorhom/bottom-sheet/lib/commonjs/components/bottomSheetBackdrop/constants'),
);
jest.mock(
  '@gorhom/bottom-sheet/src/components/bottomSheetBackdrop/styles',
  () =>
    require('@gorhom/bottom-sheet/lib/commonjs/components/bottomSheetBackdrop/styles'),
);
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.useFakeTimers();
const { PerpsHeaderTitle } =
  require('../PerpsHeaderTitle') as typeof import('../PerpsHeaderTitle');
const { PerpsFavoriteButton } =
  require('../PerpsFavoriteButton') as typeof import('../PerpsFavoriteButton');
const { PerpEditTpSlPriceTag } =
  require('../PerpEditTpSlPriceTag') as typeof import('../PerpEditTpSlPriceTag');
const { PerpsSlider } =
  require('../PerpsSlider') as typeof import('../PerpsSlider');
const { PerpsProSlider } =
  require('@/screens/PerpsPro/components/common/PerpsProSlider') as typeof import('@/screens/PerpsPro/components/common/PerpsProSlider');
const { PerpsProManageMarginSlider } =
  require('@/screens/PerpsPro/components/positions/PerpsProManageMarginSlider') as typeof import('@/screens/PerpsPro/components/positions/PerpsProManageMarginSlider');
const { getVisibleBlockingModalIds, MODAL_GATE_IDS } =
  require('@/utils/modalGate') as typeof import('@/utils/modalGate');

const safe = (child: React.ReactNode) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 393, height: 852 },
      insets: { top: 0, bottom: 0, left: 0, right: 0 },
    }}>
    <BottomSheetModalProvider>{child}</BottomSheetModalProvider>
  </SafeAreaProvider>
);
afterEach(async () => {
  await cleanupAsync();
  jest.clearAllTimers();
});

it.each(['simple', 'leverage', 'order', 'margin'] as const)(
  'connects native touch events through the real %s wrapper, controlled state and formatting',
  kind => {
    const changes: number[] = [];
    function ControlledSlider() {
      const [value, setValue] = React.useState(
        kind === 'leverage' ? 1 : kind === 'margin' ? 10.13 : 0,
      );
      const onChange = (next: number) => {
        changes.push(next);
        setValue(next);
      };
      return (
        <View>
          <Text testID="gesture-result">{String(value)}</Text>
          {kind === 'simple' ? (
            <PerpsSlider value={value} onValueChange={onChange} showNodes />
          ) : kind === 'margin' ? (
            <PerpsProManageMarginSlider
              value={String(value)}
              minimum="10.13"
              maximum="20.13"
              onValueChange={next => onChange(Number(next))}
            />
          ) : (
            <PerpsProSlider
              value={value}
              onValueChange={onChange}
              minimumValue={kind === 'leverage' ? 1 : 0}
              maximumValue={kind === 'leverage' ? 40 : 100}
              tone="neutral"
              appearance={
                kind === 'leverage' ? 'leverage-dialog' : 'order-dialog'
              }
            />
          )}
        </View>
      );
    }
    const ui = render(safe(<ControlledSlider />));
    const input = ui.UNSAFE_getByType(PerpsGestureSlider);
    const host = input.findAllByType(View).find(node => node.props.onLayout)!;
    act(() =>
      host.props.onLayout({
        nativeEvent: { layout: { width: 220, height: 40 } },
      }),
    );
    const gesture = ui.UNSAFE_getByType(GestureDetector).props.gesture;
    const stateEvent = {
      handlerTag: 0,
      state: State.ACTIVE,
      oldState: State.BEGAN,
      numberOfPointers: 1,
      pointerType: PointerType.TOUCH,
    };
    const manager = {
      handlerTag: 0,
      begin: () => undefined,
      activate: () => gesture.handlers.onStart(stateEvent),
      end: () => gesture.handlers.onFinalize(stateEvent, true),
      fail: () => gesture.handlers.onFinalize(stateEvent, false),
    };
    const touch = (x: number) => {
      const point = { id: 1, x, y: 20, absoluteX: x + 50, absoluteY: 100 };
      return {
        handlerTag: 0,
        state: State.ACTIVE,
        eventType: 1,
        numberOfTouches: 1,
        pointerType: PointerType.TOUCH,
        changedTouches: [point],
        allTouches: [point],
      };
    };
    const thumbWidth = kind === 'simple' ? 16 : 20;
    const travel = 220 - thumbWidth;
    act(() => gesture.handlers.onTouchesDown(touch(20 + travel / 4), manager));
    act(() =>
      gesture.handlers.onTouchesMove(touch(20 + (travel * 3) / 4), manager),
    );
    act(() => gesture.handlers.onTouchesMove(touch(500), manager));
    act(() => gesture.handlers.onTouchesUp(touch(500), manager));
    expect(changes).toEqual(
      kind === 'leverage'
        ? [11, 31, 40]
        : kind === 'margin'
        ? [12.63, 17.63, 20.13]
        : [25, 75, 100],
    );
    expect(ui.getByTestId('gesture-result').props.children).toBe(
      String(kind === 'leverage' ? 40 : kind === 'margin' ? 20.13 : 100),
    );
  },
);

it('keeps coin selection and live price in the compact header and restores the favorite and wallet controls on scroll back', () => {
  const ref = React.createRef<AccountHeaderHandle>();
  const presenter = createAccountHeaderPresentation(next =>
    ref.current?.update(next),
  );
  const select = jest.fn();
  const selectAccount = jest.fn();
  const ui = render(
    safe(
      <PerpsHeaderTitle
        ref={ref}
        snapshotRef={presenter.snapshot}
        coin="ETH"
        displayName="ETH"
        popupIsOpen={false}
        onSelectCoin={select}
        onSelectAccount={selectAccount}
      />,
    ),
  );
  expect(ui.UNSAFE_queryAllByType(PerpsFavoriteButton)).toHaveLength(1);
  fireEvent.press(ui.getByTestId('perps-account-trigger'));
  expect(selectAccount).toHaveBeenCalledTimes(1);
  fireEvent.press(ui.getByText('ETH/USDC'));
  act(() => {
    presenter.quote(accountHeaderQuote(110, 2), true);
    presenter.layout(62);
    presenter.scroll(70);
  });
  expect(ui.getByText('$110.00')).toBeTruthy();
  expect(ui.queryByText('+10.00%')).toBeNull();
  expect(ui.queryByText('24h')).toBeNull();
  expect(ui.UNSAFE_queryAllByType(PerpsFavoriteButton)).toHaveLength(0);
  expect(ui.queryByTestId('perps-account-trigger')).toBeNull();
  act(() => presenter.quote(accountHeaderQuote(111, 2), true));
  expect(ui.getByText('$111.00')).toBeTruthy();
  fireEvent.press(ui.getByText('ETH/USDC'));
  expect(select).toHaveBeenCalledTimes(2);
  // The arrow's native SVG boundary stays present in both states.
  expect(
    ui
      .UNSAFE_getAllByType(View)
      .filter(node => node.props.width === 18 && node.props.height === 18),
  ).toHaveLength(1);
  act(() => presenter.scroll(0));
  expect(ui.queryByText('$111.00')).toBeNull();
  expect(ui.UNSAFE_queryAllByType(PerpsFavoriteButton)).toHaveLength(1);
  fireEvent.press(ui.getByTestId('perps-account-trigger'));
  expect(selectAccount).toHaveBeenCalledTimes(2);
  expect(
    ui
      .UNSAFE_getAllByType(View)
      .filter(node => node.props.width === 18 && node.props.height === 18),
  ).toHaveLength(1);
});

it('uses the whole new price tag to cancel and preserves the default trigger presentation', async () => {
  const cancel = jest.fn(async () => {});
  const approve = jest.fn(async () => {});
  const props = {
    coin: 'ETH',
    entryPrice: 100,
    markPrice: 110,
    initTpOrSlPrice: '120',
    direction: 'Long' as const,
    size: 1,
    margin: 20,
    leverage: 5,
    liqPrice: 80,
    pxDecimals: 2,
    szDecimals: 3,
    actionType: 'tp' as const,
    quoteAsset: 'USDC',
    type: 'hasPosition' as const,
    handleSetAutoClose: jest.fn(async () => {}),
    handleCancelAutoClose: cancel,
    handleActionApproveStatus: approve,
  };
  const ui = render(
    safe(
      <PerpEditTpSlPriceTag {...props} variant="position" estimatedPnl={20} />,
    ),
  );
  await act(async () => fireEvent.press(ui.getByText('120 USDC')));
  await act(async () =>
    fireEvent.press(
      ui.getByText(/page.perpsDetail.simpleAccount.estimatedPnl/),
    ),
  );
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(approve).toHaveBeenCalledTimes(2);
  ui.rerender(safe(<PerpEditTpSlPriceTag {...props} />));
  expect(ui.getByText('$120')).toBeTruthy();
  expect(
    ui.queryByText(/page.perpsDetail.simpleAccount.estimatedPnl/),
  ).toBeNull();
  ui.rerender(
    safe(
      <PerpEditTpSlPriceTag {...props} initTpOrSlPrice="" variant="position" />,
    ),
  );
  await act(async () => fireEvent.press(ui.getByText('-')));
  expect(getVisibleBlockingModalIds()).toContain(
    MODAL_GATE_IDS.perpsEditTpSlPrice,
  );
  expect(cancel).toHaveBeenCalledTimes(2);
  fireEvent.changeText(ui.getByPlaceholderText('$0'), '120');
  fireEvent.press(ui.getByTestId('perps-tpsl-editor-back'));
  expect(ui.queryByPlaceholderText('$0')).toBeNull();
  expect(getVisibleBlockingModalIds()).not.toContain(
    MODAL_GATE_IDS.perpsEditTpSlPrice,
  );
  await act(async () => fireEvent.press(ui.getByText('-')));
  expect(ui.getByPlaceholderText('$0').props.value).toBe('');
  expect(props.handleSetAutoClose).not.toHaveBeenCalled();
});

it('swaps only a set position tag X for the shared spinner while cancelling', () => {
  const props = {
    coin: 'ETH',
    entryPrice: 100,
    markPrice: 110,
    initTpOrSlPrice: '120',
    direction: 'Long' as const,
    size: 1,
    margin: 20,
    leverage: 5,
    liqPrice: 80,
    pxDecimals: 2,
    szDecimals: 3,
    actionType: 'tp' as const,
    quoteAsset: 'USDC',
    type: 'hasPosition' as const,
    handleSetAutoClose: jest.fn(async () => {}),
    handleCancelAutoClose: jest.fn(async () => {}),
  };
  const ui = render(
    safe(<PerpEditTpSlPriceTag {...props} variant="position" />),
  );
  // Every SVG shares one mock type here; the X is the 16pt icon outside the
  // spinner.
  const xIcons = () => {
    const spinnerIcons = new Set(
      ui
        .UNSAFE_queryAllByType(CircleSpinnerCC)
        .flatMap(spinner => spinner.findAllByType(PositionCancel)),
    );
    return ui
      .UNSAFE_queryAllByType(PositionCancel)
      .filter(
        node =>
          node.props.width === 16 &&
          node.props.height === 16 &&
          !spinnerIcons.has(node),
      );
  };
  expect(xIcons()).toHaveLength(1);
  const cancelColor = xIcons()[0].props.color;
  expect(ui.UNSAFE_queryByType(CircleSpinnerCC)).toBeNull();

  ui.rerender(
    safe(
      <PerpEditTpSlPriceTag
        {...props}
        variant="position"
        actionPending
        cancelPending
      />,
    ),
  );
  const spinner = ui.UNSAFE_getByType(CircleSpinnerCC);
  // Same 16pt slot and colour as the X, so the tag geometry never shifts.
  expect(spinner.props).toMatchObject({ size: 16, color: cancelColor });
  // The 24pt asset must render at 16pt, or it orbits the 16pt rotating box.
  expect(spinner.findByType(PositionCancel).props).toMatchObject({
    width: 16,
    height: 16,
  });
  expect(xIcons()).toHaveLength(0);
  expect(ui.getByText('120 USDC')).toBeTruthy();
  expect(ui.getByRole('button').props.accessibilityState).toEqual({
    busy: true,
    disabled: true,
  });

  // A set in flight (pending without cancel) keeps the X.
  ui.rerender(
    safe(<PerpEditTpSlPriceTag {...props} variant="position" actionPending />),
  );
  expect(ui.UNSAFE_queryByType(CircleSpinnerCC)).toBeNull();
  expect(xIcons()).toHaveLength(1);

  // Draft tags in the open popup never show it.
  ui.rerender(safe(<PerpEditTpSlPriceTag {...props} cancelPending />));
  expect(ui.UNSAFE_queryByType(CircleSpinnerCC)).toBeNull();
  expect(xIcons()).toHaveLength(1);
});

it('gives every Simple slider the throttled Perps Pro haptic per step', () => {
  let now = 1_000;
  const dateNow = jest.spyOn(Date, 'now').mockImplementation(() => now);
  const trigger = require('react-native-haptic-feedback').trigger;
  trigger.mockClear();
  const change = jest.fn();
  try {
    const ui = render(safe(<PerpsSlider value={0} onValueChange={change} />));
    const slide = (value: number, elapsed = 100) => {
      now += elapsed;
      act(() =>
        ui.UNSAFE_getByType(PerpsGestureSlider).props.onValueChange(value),
      );
    };
    [1, 1, 2, 50].forEach(value => slide(value));
    expect(trigger).toHaveBeenCalledTimes(3);
    slide(51, 20);
    expect(trigger).toHaveBeenCalledTimes(3);
    expect(change.mock.calls.map(([value]) => value)).toEqual([
      1, 1, 2, 50, 51,
    ]);

    // Edit margin moves by 0.01, but pulses per 1% of its range.
    const margin = { minValue: 10, maxValue: 20, step: 0.01, value: 10 };
    ui.rerender(safe(<PerpsSlider {...margin} onValueChange={change} />));
    slide(10.04);
    expect(trigger).toHaveBeenCalledTimes(3);
    slide(10.1);
    expect(trigger).toHaveBeenCalledTimes(4);

    ui.rerender(
      safe(<PerpsSlider {...margin} onValueChange={change} disabled />),
    );
    change.mockClear();
    slide(15);
    expect(trigger).toHaveBeenCalledTimes(4);
    expect(change).not.toHaveBeenCalled();
  } finally {
    dateNow.mockRestore();
  }
});

it.each(
  [false, true, undefined].flatMap(result =>
    (['position', undefined] as const).map(variant => ({ result, variant })),
  ),
)(
  'keeps the $variant editor open only for a rejected result ($result)',
  async ({ result, variant }) => {
    const submit = jest.fn(async () => result);
    const ui = render(
      safe(
        <PerpEditTpSlPriceTag
          coin="ETH"
          variant={variant}
          actionType="tp"
          type={variant === 'position' ? 'hasPosition' : 'openPosition'}
          entryPrice={100}
          markPrice={110}
          initTpOrSlPrice=""
          direction="Long"
          size={1}
          margin={20}
          leverage={5}
          liqPrice={80}
          pxDecimals={2}
          szDecimals={3}
          quoteAsset="USDC"
          handleSetAutoClose={submit}
          handleCancelAutoClose={async () => {}}
        />,
      ),
    );
    await act(async () => fireEvent.press(ui.getByText('-')));
    fireEvent.changeText(ui.getByPlaceholderText('$0'), '120');
    await act(async () => fireEvent.press(ui.getByText('global.confirm')));
    expect(submit).toHaveBeenCalledWith('120');
    const editorOpen = result === false;
    expect(ui.queryByPlaceholderText('$0')?.props.value).toBe(
      editorOpen ? '$120' : undefined,
    );
    expect(
      getVisibleBlockingModalIds().includes(MODAL_GATE_IDS.perpsEditTpSlPrice),
    ).toBe(editorOpen);
  },
);

it('keeps a later password surface above the position draft through quote updates and cancellation', async () => {
  const originalOS = Platform.OS;
  Platform.OS = 'android';
  const backListeners = new Set<() => boolean | null | undefined>();
  const back = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, listener) => {
      backListeners.add(listener);
      return { remove: () => backListeners.delete(listener) };
    });
  const dispatchBack = () =>
    [...backListeners].reverse().some(listener => listener());
  const approve = jest.fn(async () => {});
  const accepted = jest.fn();
  let requestPassword: () => Promise<boolean>;
  const submit = jest.fn(async () => {
    const unlocked = await requestPassword();
    if (unlocked) {
      accepted();
    }
    return unlocked;
  });

  // The password surface is a fixture and the sheet is a lifecycle mock. The
  // editor, Back ownership, request lifecycle and modal gate are real; native
  // stacking, touch and keyboard are not covered here.
  function PasswordSurface({ complete }: { complete: (ok: boolean) => void }) {
    const { hostName } = useBottomSheetModalInternal();
    const [password, setPassword] = React.useState('');
    React.useEffect(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          complete(false);
          return true;
        },
      );
      return () => subscription.remove();
    }, [complete]);
    return (
      <Portal hostName={hostName} name="test-password-surface">
        <View key="test-password-surface">
          <TextInput
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity onPress={() => complete(true)}>
            <Text>Unlock fixture</Text>
          </TouchableOpacity>
        </View>
      </Portal>
    );
  }
  function EditorWithPassword({ markPrice }: { markPrice: number }) {
    const [pending, setPending] = React.useState<{
      resolve: (ok: boolean) => void;
    }>();
    requestPassword = () => new Promise(resolve => setPending({ resolve }));
    const complete = React.useCallback(
      (ok: boolean) => {
        pending?.resolve(ok);
        setPending(undefined);
      },
      [pending],
    );
    return (
      <>
        <PerpEditTpSlPriceTag
          coin="ETH"
          variant="position"
          actionType="tp"
          type="hasPosition"
          entryPrice={100}
          markPrice={markPrice}
          initTpOrSlPrice=""
          direction="Long"
          size={1}
          margin={20}
          leverage={5}
          liqPrice={80}
          pxDecimals={2}
          szDecimals={3}
          quoteAsset="USDC"
          handleActionApproveStatus={approve}
          handleSetAutoClose={submit}
          handleCancelAutoClose={async () => {}}
        />
        {pending && <PasswordSurface complete={complete} />}
      </>
    );
  }
  try {
    const ui = render(safe(<EditorWithPassword markPrice={110} />));
    expect(getVisibleBlockingModalIds()).not.toContain(
      MODAL_GATE_IDS.perpsEditTpSlPrice,
    );
    expect(backListeners.size).toBe(0);
    await act(async () => fireEvent.press(ui.getByText('-')));
    expect(approve).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
    const sheet = () => ui.UNSAFE_getByType(BottomSheetModal).props;
    expect(sheet().enablePanDownToClose).toBe(true);
    const draft = ui.getByPlaceholderText('$0');
    fireEvent.changeText(draft, '120');
    const confirm = ui.getByRole('button', { name: 'global.confirm' });
    await act(async () => {
      fireEvent.press(confirm);
    });
    const password = ui.getByPlaceholderText('Password');
    const placeholders = () =>
      ui
        .UNSAFE_getAllByType(NativeTextInput)
        .map(node => node.props.placeholder);
    expect(placeholders()).toEqual(['$0', 'Password']);
    // A pending signature must not lose its editor to a swipe.
    expect(sheet().enablePanDownToClose).toBe(false);
    // Nor to the title bar's Back.
    fireEvent.press(ui.getByTestId('perps-tpsl-editor-back'));
    expect(ui.getByPlaceholderText('$0')).toBe(draft);
    expect(backListeners.size).toBe(2);
    expect(submit).toHaveBeenCalledWith('120');
    expect(accepted).not.toHaveBeenCalled();
    expect(getVisibleBlockingModalIds()).toContain(
      MODAL_GATE_IDS.perpsEditTpSlPrice,
    );

    ui.rerender(safe(<EditorWithPassword markPrice={111} />));
    expect(ui.getByPlaceholderText('$0')).toBe(draft);
    expect(draft.props.value).toBe('$120');
    expect(ui.getByPlaceholderText('Password')).toBe(password);
    expect(placeholders()).toEqual(['$0', 'Password']);
    fireEvent.changeText(password, 'fixture-password');
    expect(password.props.value).toBe('fixture-password');
    fireEvent.press(confirm);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledTimes(1);

    await act(async () => {
      expect(dispatchBack()).toBe(true);
    });
    expect(ui.queryByPlaceholderText('Password')).toBeNull();
    expect(ui.getByPlaceholderText('$0')).toBe(draft);
    expect(draft.props.value).toBe('$120');
    expect(accepted).not.toHaveBeenCalled();
    expect(backListeners.size).toBe(1);

    await act(async () => {
      fireEvent.press(confirm);
    });
    expect(ui.getByPlaceholderText('Password')).toBeTruthy();
    await act(async () => {
      fireEvent.press(ui.getByText('Unlock fixture'));
    });
    expect(submit).toHaveBeenCalledTimes(2);
    expect(accepted).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledTimes(1);
    expect(ui.queryByPlaceholderText('$0')).toBeNull();
    expect(getVisibleBlockingModalIds()).not.toContain(
      MODAL_GATE_IDS.perpsEditTpSlPrice,
    );
    expect(backListeners.size).toBe(0);
    expect(dispatchBack()).toBe(false);

    await act(async () => fireEvent.press(ui.getByText('-')));
    expect(ui.getByPlaceholderText('$0')).toBeTruthy();
    act(() => {
      expect(dispatchBack()).toBe(true);
    });
    expect(ui.queryByPlaceholderText('$0')).toBeNull();
    expect(getVisibleBlockingModalIds()).not.toContain(
      MODAL_GATE_IDS.perpsEditTpSlPrice,
    );
    expect(backListeners.size).toBe(0);
  } finally {
    await cleanupAsync();
    back.mockRestore();
    Platform.OS = originalOS;
  }
});

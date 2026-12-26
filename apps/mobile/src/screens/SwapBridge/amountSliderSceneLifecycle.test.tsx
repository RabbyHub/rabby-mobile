import React from 'react';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { act, render, renderHook } from '@testing-library/react-native';
import { AutoShrinkAmountTextInput } from '@/components/AutoShrinkAmountTextInput';
import { GestureSlider } from '@/components/GestureSlider';
import { SliderBubblePortal } from '../Swap/components/Slider';
import { SwapTokenItem } from '../Swap/components/Token';
import BridgeToken from '../Bridge/components/BridgeToken';
import { useAmountSliderInput } from './hooks/useAmountSliderPreview';

let mockSliderMounts = 0;
let mockSliderUnmounts = 0;
const mockTokenPickerRender = jest.fn();
const mockChainPickerRender = jest.fn();

// Component contract only: native view recycling still needs iOS verification.
jest.mock('@/components/GestureSlider', () => ({
  GestureSlider: (props: React.ComponentProps<typeof GestureSlider>) => {
    const ReactModule = require('react');
    const current = ReactModule.useRef(props);
    current.current = props;
    ReactModule.useLayoutEffect(() => {
      mockSliderMounts += 1;
      return () => {
        mockSliderUnmounts += 1;
      };
    }, []);
    ReactModule.useLayoutEffect(() => {
      if (!props.interactive) {
        // The real slider releases an interrupted drag when its native surface
        // detaches as the scene deactivates.
        current.current.onSlidingComplete?.(current.current.value);
      }
    }, [props.interactive]);
    return null;
  },
}));
jest.mock('../Swap/components/Slider', () => ({
  SliderBubblePortal: require('react').forwardRef(() => null),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/AutoShrinkAmountTextInput', () => ({
  AutoShrinkAmountText: require('react-native').Text,
  AutoShrinkAmountTextInput: require('react-native').TextInput,
}));
jest.mock('@/utils/chain', () => ({ findChainByEnum: () => undefined }));
jest.mock('@/utils/number', () => ({
  formatTokenAmount: String,
  formatTokenAmountInput: String,
  formatUsdValue: String,
}));
jest.mock('../Swap/utils', () => ({
  tokenAmountBn: (token: TokenItem) =>
    new (require('bignumber.js'))(token.amount),
}));
jest.mock('../Bridge/hooks', () => ({ useBridgeSupportedChains: () => [] }));
jest.mock('../Bridge/components/ChainInfo', () => ({
  ChainInfo: () => {
    mockChainPickerRender();
    return null;
  },
}));
jest.mock('../Bridge/components/BridgeToTokenSelect', () => () => null);
jest.mock('../Swap/components/TokenSelect', () => () => {
  mockTokenPickerRender();
  return null;
});
jest.mock('../Swap/components/SwapToTokenSelect', () => () => null);
jest.mock('@/assets2024/icons/swap/wallet-cc.svg', () => () => null);

beforeEach(() => {
  mockSliderMounts = 0;
  mockSliderUnmounts = 0;
});

it('checks the current signing lock when a queued slider touch starts', () => {
  const control = {
    key: 'pair',
    percent: 0,
    pending: false,
    start: jest.fn(() => true),
    finish: jest.fn(),
    previewAmount: String,
  };
  const initialProps = { disabled: false, signing: false };
  const { result, rerender } = renderHook(
    ({ disabled, signing }: typeof initialProps) =>
      useAmountSliderInput(control, disabled, () => !signing),
    { initialProps },
  );
  const initialInput = result.current;
  rerender({ disabled: false, signing: true });
  expect(result.current).toBe(initialInput);
  expect(initialInput.start()).toBe(false);
  rerender({ disabled: true, signing: false });
  expect(result.current.start()).toBe(false);
  expect(control.start).not.toHaveBeenCalled();
  rerender({ disabled: false, signing: false });
  expect(result.current.start()).toBe(true);
});

it.each(['swap', 'bridge'] as const)(
  '%s keeps its slider on screen and only releases the drag on deactivation',
  scene => {
    const onChangeSlider = jest.fn();
    const element = (sceneActive: boolean, key = 'original') => {
      const slider = {
        key,
        percent: 37,
        pending: sceneActive,
        disabled: false,
        start: () => true,
        finish: onChangeSlider,
        previewAmount: () => '1.23',
      };
      return scene === 'swap' ? (
        <SwapTokenItem
          type="from"
          sceneActive={sceneActive}
          slider={slider}
          value="1.23"
          chainId="eth"
          onTokenChange={jest.fn()}
        />
      ) : (
        <BridgeToken
          type="from"
          sceneActive={sceneActive}
          slider={slider}
          value="1.23"
          account={null}
          onChangeToken={jest.fn()}
          onChangeChain={jest.fn()}
        />
      );
    };
    const ui = render(element(true));
    const input = ui.UNSAFE_getByType(AutoShrinkAmountTextInput);

    for (let cycle = 0; cycle < 2; cycle++) {
      act(() => {
        ui.UNSAFE_getByType(GestureSlider).props.onSlidingStart(37);
      });
      expect(ui.UNSAFE_getByType(SliderBubblePortal).props.visible).toBe(true);

      ui.rerender(element(false));
      // The track stays visible for the whole pager transition; only the
      // native gesture surface detaches while the scene is inactive.
      expect(ui.UNSAFE_getByType(GestureSlider).props.interactive).toBe(false);
      expect(ui.UNSAFE_getByType(SliderBubblePortal).props.visible).toBe(false);
      expect(mockSliderUnmounts).toBe(0);
      expect(mockSliderMounts).toBe(1);
      expect(onChangeSlider).toHaveBeenLastCalledWith(37);

      ui.rerender(element(true));
      expect(mockSliderMounts).toBe(1);
      expect(ui.UNSAFE_getByType(GestureSlider).props.interactive).toBe(true);
      expect(ui.UNSAFE_getByType(GestureSlider).props.value).toBe(37);
      expect(ui.UNSAFE_getByType(SliderBubblePortal).props.visible).toBe(false);
      expect(ui.UNSAFE_getByType(AutoShrinkAmountTextInput)).toBe(input);
      expect(input.props.value).toBe('1.23');
    }
    ui.rerender(element(true, 'new wallet or pair'));
    expect(mockSliderUnmounts).toBe(1);
    expect(mockSliderMounts).toBe(2);
    expect(ui.UNSAFE_getByType(AutoShrinkAmountTextInput)).toBe(input);
  },
);

it.each(['swap', 'bridge'] as const)(
  'updates only the %s amount card until release',
  scene => {
    const token = {
      id: 'eth',
      chain: 'eth',
      amount: 200,
      price: 4,
      decimals: 18,
    } as TokenItem;
    const finish = jest.fn();
    const pageRender = jest.fn();
    function Page({ unitsPerPercent = 2 }: { unitsPerPercent?: number }) {
      pageRender();
      const [dragging, setDragging] = React.useState(false);
      const [percent, setPercent] = React.useState(0);
      const slider = {
        key: 'wallet and pair',
        percent,
        pending: dragging,
        disabled: false,
        previewAmount: (v: number) => String(v * unitsPerPercent),
        start: () => {
          setDragging(true);
          return true;
        },
        finish: (v: number) => {
          finish(v);
          setPercent(v);
          setDragging(false);
        },
      };
      return scene === 'swap' ? (
        <SwapTokenItem
          type="from"
          token={token}
          value={String(percent * 2)}
          slider={slider}
          chainId="eth"
          onTokenChange={jest.fn()}
        />
      ) : (
        <BridgeToken
          type="from"
          token={token}
          value={String(percent * 2)}
          slider={slider}
          account={null}
          onChangeToken={jest.fn()}
          onChangeChain={jest.fn()}
        />
      );
    }
    const ui = render(<Page />);
    const slider = ui.UNSAFE_getByType(GestureSlider);
    const input = ui.UNSAFE_getByType(AutoShrinkAmountTextInput);
    act(() => slider.props.onSlidingStart(0));
    pageRender.mockClear();
    mockTokenPickerRender.mockClear();
    mockChainPickerRender.mockClear();
    for (let v = 1; v <= 75; v++) {
      act(() => slider.props.onValueChange(v));
    }
    expect(input.props.value).toBe('150');
    expect(ui.getByText('75%')).toBeTruthy();
    expect(ui.getByText('600')).toBeTruthy();
    expect(finish).not.toHaveBeenCalled();
    expect(pageRender).not.toHaveBeenCalled();
    expect(mockTokenPickerRender).not.toHaveBeenCalled();
    expect(mockChainPickerRender).not.toHaveBeenCalled();
    act(() => slider.props.onSlidingComplete(75));
    expect(finish.mock.calls).toEqual([[75]]);
    expect(input.props.value).toBe('150');
    expect(ui.UNSAFE_getByType(SliderBubblePortal).props.visible).toBe(false);
    // 余额更新后，显示金额仍须与报价一致。
    ui.rerender(<Page unitsPerPercent={3} />);
    expect(input.props.value).toBe('150');
  },
);

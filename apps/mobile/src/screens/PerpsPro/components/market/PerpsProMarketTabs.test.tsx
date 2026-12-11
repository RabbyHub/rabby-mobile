import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { RoundedFontStyles } from '@/core/utils/fonts';

const mockScrollTo = jest.fn();

jest.mock('@/assets2024/icons/perps/PerpsProMarketTabFavorite.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy({}, { get: (_target, key) => String(key) });
    return { colorsTurbo, styles: getStyle({ colorsTurbo }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('react-native-reanimated', () => {
  const ReactNative = require('react-native');
  return {
    __esModule: true,
    default: { Text: ReactNative.Text, View: ReactNative.View },
    Easing: { bezier: jest.fn(() => jest.fn()) },
    ReduceMotion: { System: 'system' },
    cancelAnimation: jest.fn(),
    useAnimatedStyle: (factory: () => object) => factory(),
    withTiming: (target: number) => target,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  return {
    ScrollView: ReactModule.forwardRef(
      (
        { children, ...props }: { children: React.ReactNode },
        ref: React.Ref<unknown>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          scrollTo: mockScrollTo,
        }));
        return ReactModule.createElement(ReactNative.View, props, children);
      },
    ),
  };
});

import {
  PerpsProMarketTabs,
  usePerpsProMarketTabLayout,
} from './PerpsProMarketTabs';

const tabs = [
  { id: 'all', label: 'All' },
  { id: 'layer-one', label: 'Layer 1' },
  { id: 'meme', label: 'Meme' },
  { id: 'last-category', label: 'Last category' },
] as const;
const indicatorPosition = { value: 0 } as SharedValue<number>;

describe('PerpsProMarketTabs', () => {
  it('paints the Favorites star like the favorited row star', () => {
    render(
      <PerpsProMarketTabs
        activeTab="favorites"
        indicatorPosition={indicatorPosition}
        onChange={jest.fn()}
        tabs={[{ id: 'favorites', label: 'Favorites' }, ...tabs]}
      />,
    );
    const favoritesTab = screen.getByTestId('perps-pro-market-tab-favorites');
    expect(favoritesTab.props.accessibilityLabel).toBe('Favorites');
    expect(
      favoritesTab
        .findAll(node => typeof node.props.color === 'string')
        .map(node => node.props.color),
    ).toEqual(expect.arrayContaining(['neutral-info', 'orange-default']));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    indicatorPosition.value = 0;
  });

  it('uses initial geometry without issuing a post-mount scroll, then animates normal tab changes', () => {
    const layout = {
      viewportWidth: 200,
      contentWidth: 540,
      frames: {
        all: { height: 34, width: 50, x: 16, y: 0 },
        'last-category': { height: 34, width: 70, x: 450, y: 0 },
      },
    };
    const onChange = jest.fn();
    const view = render(
      <PerpsProMarketTabs
        activeTab="last-category"
        initialLayout={layout}
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={[tabs[0], tabs[3]]}
      />,
    );
    expect(
      screen.getByTestId('perps-pro-market-tabs').props.contentOffset,
    ).toEqual({ x: 340, y: 0 });
    expect(mockScrollTo).not.toHaveBeenCalled();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-tab-last-category').props.style,
      ).width,
    ).toBeUndefined();
    act(() => {
      fireEvent(screen.getByTestId('perps-pro-market-tabs'), 'layout', {
        nativeEvent: { layout: { height: 38, width: 200, x: 0, y: 0 } },
      });
      screen
        .getByTestId('perps-pro-market-tabs')
        .props.onContentSizeChange(540, 38);
      fireEvent(
        screen.getByTestId('perps-pro-market-tab-last-category'),
        'layout',
        {
          nativeEvent: { layout: layout.frames['last-category'] },
        },
      );
    });
    expect(mockScrollTo).not.toHaveBeenCalled();
    view.rerender(
      <PerpsProMarketTabs
        activeTab="all"
        initialLayout={layout}
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={[tabs[0], tabs[3]]}
      />,
    );
    expect(mockScrollTo).toHaveBeenCalledTimes(1);
    expect(mockScrollTo).toHaveBeenCalledWith({
      animated: true,
      x: 0,
    });
    // contentOffset is an initial native prop, never a second scroll owner.
    expect(
      screen.getByTestId('perps-pro-market-tabs').props.contentOffset,
    ).toEqual({ x: 340, y: 0 });
  });

  it('positions a restored trailing tab without animating its first mount', () => {
    const onChange = jest.fn();
    render(
      <PerpsProMarketTabs
        activeTab="last-category"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs}
      />,
    );
    const strip = screen.getByTestId('perps-pro-market-tabs');
    const lastTab = screen.getByTestId('perps-pro-market-tab-last-category');

    act(() => {
      fireEvent(strip, 'layout', {
        nativeEvent: { layout: { height: 40, width: 200, x: 0, y: 0 } },
      });
      strip.props.onContentSizeChange(540, 40);
      fireEvent(lastTab, 'layout', {
        nativeEvent: { layout: { height: 40, width: 70, x: 450, y: 0 } },
      });
    });

    expect(mockScrollTo).toHaveBeenCalledWith({
      animated: false,
      x: 340,
    });
    expect(mockScrollTo).toHaveBeenCalledTimes(1);
    expect(lastTab.props.accessibilityState).toEqual({ selected: true });
  });

  it('animates a later active-tab change after the initial position is ready', () => {
    const onChange = jest.fn();
    const view = render(
      <PerpsProMarketTabs
        activeTab="all"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs}
      />,
    );
    const strip = screen.getByTestId('perps-pro-market-tabs');
    const allTab = screen.getByTestId('perps-pro-market-tab-all');
    const lastTab = screen.getByTestId('perps-pro-market-tab-last-category');

    act(() => {
      fireEvent(strip, 'layout', {
        nativeEvent: { layout: { height: 40, width: 200, x: 0, y: 0 } },
      });
      strip.props.onContentSizeChange(540, 40);
      fireEvent(allTab, 'layout', {
        nativeEvent: { layout: { height: 40, width: 50, x: 15, y: 0 } },
      });
      fireEvent(lastTab, 'layout', {
        nativeEvent: { layout: { height: 40, width: 70, x: 450, y: 0 } },
      });
    });

    expect(mockScrollTo).toHaveBeenLastCalledWith({
      animated: false,
      x: 0,
    });

    view.rerender(
      <PerpsProMarketTabs
        activeTab="last-category"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs}
      />,
    );

    expect(mockScrollTo).toHaveBeenLastCalledWith({
      animated: true,
      x: 340,
    });
    expect(mockScrollTo).toHaveBeenCalledTimes(2);
    expect(lastTab.props.accessibilityState).toEqual({ selected: true });
  });

  it('repositions the same active tab without animation when geometry changes', () => {
    render(
      <PerpsProMarketTabs
        activeTab="last-category"
        indicatorPosition={indicatorPosition}
        onChange={jest.fn()}
        tabs={tabs}
      />,
    );
    const strip = screen.getByTestId('perps-pro-market-tabs');
    const lastTab = screen.getByTestId('perps-pro-market-tab-last-category');

    act(() => {
      fireEvent(strip, 'layout', {
        nativeEvent: { layout: { height: 40, width: 200, x: 0, y: 0 } },
      });
      strip.props.onContentSizeChange(540, 40);
      fireEvent(lastTab, 'layout', {
        nativeEvent: { layout: { height: 40, width: 70, x: 450, y: 0 } },
      });
    });
    act(() => {
      fireEvent(strip, 'layout', {
        nativeEvent: { layout: { height: 40, width: 220, x: 0, y: 0 } },
      });
    });

    expect(mockScrollTo).toHaveBeenNthCalledWith(1, {
      animated: false,
      x: 340,
    });
    expect(mockScrollTo).toHaveBeenNthCalledWith(2, {
      animated: false,
      x: 320,
    });
    expect(mockScrollTo).toHaveBeenCalledTimes(2);
  });

  it('keeps direct tab presses controlled by the selector', () => {
    const onChange = jest.fn();
    const view = render(
      <PerpsProMarketTabs
        activeTab="last-category"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs}
      />,
    );

    fireEvent.press(screen.getByTestId('perps-pro-market-tab-all'));
    expect(onChange).toHaveBeenCalledWith('all');
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: false });

    view.rerender(
      <PerpsProMarketTabs
        activeTab="all"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs.slice(0, 2)}
      />,
    );
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: true });
    expect(
      screen.queryByTestId('perps-pro-market-tab-last-category'),
    ).toBeNull();
  });

  it('matches the approved compact typography, spacing and divider contract', () => {
    render(
      <PerpsProMarketTabs
        activeTab="all"
        indicatorPosition={indicatorPosition}
        onChange={jest.fn()}
        tabs={tabs}
      />,
    );

    const frames = [
      { id: 'all', width: 40, x: 15 },
      { id: 'layer-one', width: 70, x: 67 },
      { id: 'meme', width: 50, x: 149 },
      { id: 'last-category', width: 100, x: 211 },
    ] as const;
    act(() => {
      frames.forEach(frame => {
        fireEvent(
          screen.getByTestId(`perps-pro-market-tab-${frame.id}`),
          'layout',
          {
            nativeEvent: {
              layout: { height: 34, width: frame.width, x: frame.x, y: 0 },
            },
          },
        );
      });
    });

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-tabs-container').props.style,
      ),
    ).toMatchObject({
      height: 42,
      marginTop: 14,
    });
    const scroll = screen.getByTestId('perps-pro-market-tabs');
    const scrollStyle = StyleSheet.flatten(scroll.props.style);
    expect(scrollStyle.height).toBe(42);
    expect(scrollStyle.borderBottomWidth ?? 0).toBe(0);
    const divider = screen.getByTestId('perps-pro-market-tabs-divider');
    expect(divider.props.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(divider.props.style)).toMatchObject({
      backgroundColor: 'neutral-bg-5',
      bottom: 0,
      height: 1,
      left: 0,
      position: 'absolute',
      right: 0,
    });
    const container = screen.getByTestId('perps-pro-market-tabs-container');
    expect(
      container.children.map(child =>
        typeof child === 'string' ? child : child.props.testID,
      ),
    ).toEqual(['perps-pro-market-tabs-divider', 'perps-pro-market-tabs']);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-tab-all').props.style,
      ),
    ).toMatchObject({ height: 42, paddingHorizontal: 0, paddingTop: 12 });
    expect(
      StyleSheet.flatten(screen.getByText('All').props.style),
    ).toMatchObject({
      ...RoundedFontStyles.bold,
      fontSize: 16,
      lineHeight: 20,
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-tab-indicator', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      backgroundColor: '#23C0B0',
      bottom: 0.5,
      height: 3,
      left: 13.5,
      width: 43,
    });
  });

  it('keeps one indicator and interpolates real tab frames in both directions', () => {
    indicatorPosition.value = 1;
    const onChange = jest.fn();
    const view = render(
      <PerpsProMarketTabs
        activeTab="layer-one"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs}
      />,
    );

    act(() => {
      [
        { id: 'all', width: 40, x: 15 },
        { id: 'layer-one', width: 70, x: 67 },
        { id: 'meme', width: 50, x: 149 },
        { id: 'last-category', width: 100, x: 211 },
      ].forEach(frame => {
        fireEvent(
          screen.getByTestId(`perps-pro-market-tab-${frame.id}`),
          'layout',
          {
            nativeEvent: {
              layout: { height: 34, width: frame.width, x: frame.x, y: 0 },
            },
          },
        );
      });
    });

    expect(
      screen.getAllByTestId('perps-pro-market-tab-indicator', {
        includeHiddenElements: true,
      }),
    ).toHaveLength(1);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-tab-indicator', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      opacity: 1,
      left: 65.5,
      width: 73,
    });

    indicatorPosition.value = 1.75;
    view.rerender(
      <PerpsProMarketTabs
        activeTab="meme"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs}
      />,
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-tab-indicator', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      left: 127,
      width: 58,
    });

    indicatorPosition.value = 1.25;
    view.rerender(
      <PerpsProMarketTabs
        activeTab="layer-one"
        indicatorPosition={indicatorPosition}
        onChange={onChange}
        tabs={tabs}
      />,
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-tab-indicator', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      left: 86,
      width: 68,
    });
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: false });
  });

  it('derives the visible label highlight from the indicator presentation', () => {
    indicatorPosition.value = 1;
    render(
      <PerpsProMarketTabs
        activeTab="all"
        indicatorPosition={indicatorPosition}
        onChange={jest.fn()}
        tabs={tabs}
      />,
    );

    expect(
      StyleSheet.flatten(screen.getByText('All').props.style),
    ).toMatchObject({
      color: 'neutral-secondary',
      fontWeight: '500',
    });
    expect(
      StyleSheet.flatten(screen.getByText('Layer 1').props.style),
    ).toMatchObject({
      color: 'neutral-title-1',
      fontWeight: '700',
    });
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: true });
    expect(
      screen.getByTestId('perps-pro-market-tab-layer-one').props
        .accessibilityState,
    ).toEqual({ selected: false });
    expect(
      screen
        .getAllByText('Layer 1', { includeHiddenElements: true })
        .map(label => StyleSheet.flatten(label.props.style)),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fontWeight: '700', opacity: 0 }),
        expect.objectContaining({ position: 'absolute' }),
      ]),
    );
  });

  it('hides stale frames until a changed tab layout is measured again', () => {
    indicatorPosition.value = 1;
    const view = render(
      <View>
        <PerpsProMarketTabs
          activeTab="layer-one"
          indicatorPosition={indicatorPosition}
          key="with-leading-tab"
          onChange={jest.fn()}
          tabs={tabs}
        />
      </View>,
    );

    act(() => {
      [
        { id: 'all', width: 40, x: 15 },
        { id: 'layer-one', width: 70, x: 67 },
        { id: 'meme', width: 50, x: 149 },
        { id: 'last-category', width: 100, x: 211 },
      ].forEach(frame => {
        fireEvent(
          view.getByTestId(`perps-pro-market-tab-${frame.id}`),
          'layout',
          {
            nativeEvent: {
              layout: { height: 34, width: frame.width, x: frame.x, y: 0 },
            },
          },
        );
      });
    });
    expect(
      StyleSheet.flatten(
        view.getByTestId('perps-pro-market-tab-indicator', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({ opacity: 1 });

    indicatorPosition.value = 0;
    view.rerender(
      <View>
        <PerpsProMarketTabs
          activeTab="layer-one"
          indicatorPosition={indicatorPosition}
          key="without-leading-tab"
          onChange={jest.fn()}
          tabs={tabs.slice(1)}
        />
      </View>,
    );
    expect(
      StyleSheet.flatten(
        view.getByTestId('perps-pro-market-tab-indicator', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({ opacity: 0, width: 0 });

    act(() => {
      [
        { id: 'layer-one', width: 70, x: 15 },
        { id: 'meme', width: 50, x: 97 },
        { id: 'last-category', width: 100, x: 159 },
      ].forEach(frame => {
        fireEvent(
          view.getByTestId(`perps-pro-market-tab-${frame.id}`),
          'layout',
          {
            nativeEvent: {
              layout: { height: 34, width: frame.width, x: frame.x, y: 0 },
            },
          },
        );
      });
    });
    expect(
      StyleSheet.flatten(
        view.getByTestId('perps-pro-market-tab-indicator', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      opacity: 1,
      left: 13.5,
      width: 73,
    });
  });
});

describe('usePerpsProMarketTabLayout', () => {
  const candidates = [
    { id: 'favorites', label: 'Favorites' },
    { id: 'all', label: 'All' },
    { id: 'indices', label: 'Indices' },
  ];
  const initialProps = {
    candidates,
    fontScale: 1,
    language: 'en-US',
    tabs: candidates.slice(1),
    viewportWidth: 200,
  };

  it('publishes a complete dynamic layout once and cancels an unmeasured prefix insertion', () => {
    const { result, rerender } = renderHook(usePerpsProMarketTabLayout, {
      initialProps,
    });
    const onMeasure = result.current.onMeasure;
    act(() => {
      onMeasure('all', 30);
      onMeasure('indices', 90);
      onMeasure('favorites', NaN);
      onMeasure('favorites', 0);
      onMeasure('unknown', 100);
    });
    rerender({ ...initialProps, tabs: candidates });
    expect(result.current.tabs).toEqual(candidates.slice(1));
    expect(result.current.initialLayout).toBeUndefined();
    rerender(initialProps);
    act(() => onMeasure('favorites', 70));
    expect(result.current.tabs).toEqual(candidates.slice(1));
    const ready = result.current.initialLayout;
    act(() => onMeasure('favorites', 70));
    expect(result.current.initialLayout).toBe(ready);
    rerender({ ...initialProps, tabs: candidates });
    expect(result.current.initialLayout).toMatchObject({
      contentWidth: 258,
      frames: { indices: { x: 148, width: 90 } },
    });
  });

  it.each(['language', 'label', 'fontScale', 'viewportWidth'] as const)(
    'invalidates %s measurements and ignores old callbacks, including after returning to the old inputs',
    changed => {
      const { result, rerender } = renderHook(usePerpsProMarketTabLayout, {
        initialProps,
      });
      const oldMeasure = result.current.onMeasure;
      act(() => candidates.forEach(tab => oldMeasure(tab.id, 50)));
      expect(result.current.initialLayout).toBeDefined();
      const translated = candidates.map(tab => ({
        ...tab,
        label: `${tab.label} translated`,
      }));
      const nextProps = {
        ...initialProps,
        ...(changed === 'language' ? { language: 'de-DE' } : {}),
        ...(changed === 'label'
          ? { candidates: translated, tabs: translated.slice(1) }
          : {}),
        ...(changed === 'fontScale' ? { fontScale: 1.5 } : {}),
        ...(changed === 'viewportWidth' ? { viewportWidth: 300 } : {}),
      };
      rerender(nextProps);
      expect(result.current.tabs).toEqual(nextProps.tabs);
      expect(result.current.initialLayout).toBeUndefined();
      act(() => candidates.forEach(tab => oldMeasure(tab.id, 999)));
      expect(result.current.initialLayout).toBeUndefined();
      act(() =>
        candidates.forEach(tab => result.current.onMeasure(tab.id, 100)),
      );
      expect(result.current.initialLayout?.frames.indices?.width).toBe(100);
      rerender(initialProps);
      act(() => candidates.forEach(tab => oldMeasure(tab.id, 888)));
      expect(result.current.initialLayout).toBeUndefined();
      act(() =>
        candidates.forEach(tab => result.current.onMeasure(tab.id, 60)),
      );
      expect(result.current.initialLayout?.frames.indices?.width).toBe(60);
    },
  );
});

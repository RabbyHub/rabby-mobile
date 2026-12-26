import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { Pressable, View } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Gesture } from 'react-native-gesture-handler';
import type { TabBarProps } from 'react-native-collapsible-tab-view';
import { makeMutable } from 'react-native-reanimated';

import { HomeDappDrawerAndroidTabs } from './HomeDappDrawerAndroidTabs';

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => ({
    styles: getStyle({}),
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: <T,>(getStyle: T) => getStyle,
}));

const START = { x: 200, y: 400 };

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

/** Moves one finger through `path` (offsets from where it went down). */
const drag = (path: [dx: number, dy: number][]) => {
  const pan = Gesture.Pan();
  const createPan = jest.spyOn(Gesture, 'Pan').mockReturnValue(pan);
  render(
    <HomeDappDrawerAndroidTabs
      tabs={[{ id: 'all' }, { id: 'defi' }]}
      isShown={{ value: true } as any}
      renderTabContent={() => <View />}
    />,
  );
  createPan.mockRestore();

  let result: 'pending' | 'turns page' | 'left to the list' = 'pending';
  const stateManager = {
    activate: () => {
      result = 'turns page';
    },
    fail: () => {
      result = 'left to the list';
    },
  };
  const touchAt = (dx: number, dy: number) =>
    ({
      allTouches: [{ absoluteX: START.x + dx, absoluteY: START.y + dy }],
    } as never);

  pan.handlers.onTouchesDown?.(touchAt(0, 0), stateManager as never);
  for (const [dx, dy] of path) {
    if (result === 'pending') {
      pan.handlers.onTouchesMove?.(touchAt(dx, dy), stateManager as never);
    }
  }
  return result;
};

describe('HomeDappDrawerAndroidTabs swipe', () => {
  it('turns the page on a sideways drag', () => {
    expect(drag([[-5, 0]])).toBe('pending');
    expect(
      drag([
        [-5, 0],
        [-9, 2],
      ]),
    ).toBe('turns page');
  });

  it('turns the page on a diagonal drag that is not clearly a scroll', () => {
    expect(
      drag([
        [-6, 7],
        [-10, 11],
      ]),
    ).toBe('turns page');
  });

  // Turning the page cancels the scroll, so a slanted scroll must not be
  // taken before the axis verdict is in.
  it('leaves a slanted scroll to the list', () => {
    expect(
      drag([
        [-3, 7],
        [-5, 11],
        [-7, 16],
        [-30, 70],
      ]),
    ).toBe('left to the list');
  });
});

describe('HomeDappDrawerAndroidTabs page mounting', () => {
  const names = ['more', 'favorite', 'all', 'defi', 'nft'];
  const renderPager = () => {
    const isShown = makeMutable(false);
    const onTabChange = jest.fn();
    let tabBar: TabBarProps<string>;
    const view = render(
      <HomeDappDrawerAndroidTabs
        tabs={names.map(id => ({ id }))}
        isShown={isShown}
        onTabChange={onTabChange}
        renderTabBar={props => {
          tabBar = props;
          return (
            <Pressable testID="jump" onPress={() => props.onTabPress('nft')} />
          );
        }}
        renderTabContent={id => <View testID={id} />}
      />,
    );
    return {
      isShown,
      onTabChange,
      getFocus: () => tabBar.focusedTab.value,
      first: () => act(() => tabBar.onTabPress('more')),
      pages: () => names.filter(id => view.queryByTestId(id)),
      jump: () => fireEvent.press(view.getByTestId('jump')),
    };
  };

  const nextBatch = () =>
    act(() => {
      jest.runOnlyPendingTimers();
    });

  it('keeps the neighbour ready and spaces out more distant lists', () => {
    const { pages } = renderPager();
    expect(pages()).toEqual(['more']);
    nextBatch();
    expect(pages()).toEqual(names.slice(0, 2));
    act(() => {
      jest.advanceTimersByTime(50);
    });
    expect(pages()).toEqual(names.slice(0, 2));
    for (let count = 3; count <= names.length; count++) {
      nextBatch();
      expect(pages()).toEqual(names.slice(0, count));
    }
  });

  it('continues mounting one page at a time on open and keeps them on close', () => {
    const { pages, isShown } = renderPager();
    nextBatch();
    act(() => {
      isShown.value = true;
      jest.runAllTicks();
    });
    expect(pages()).toEqual(names.slice(0, 2));
    for (let count = 3; count <= names.length; count++) {
      nextBatch();
      expect(pages()).toEqual(names.slice(0, count));
    }
    act(() => {
      isShown.value = false;
    });
    nextBatch();
    expect(pages()).toEqual(names);
  });

  it('keeps a tab jump mounted when a pending background update runs', () => {
    const { pages, jump } = renderPager();
    nextBatch();
    act(() => {
      jump();
      // Let the old timer run before the jump's effect cleanup cancels it.
      jest.runOnlyPendingTimers();
    });
    expect(pages()).toEqual(names);
    nextBatch();
    expect(pages()).toEqual(names);
  });

  it('does not let a queued JS notification undo the next press', () => {
    const { first, jump, getFocus, onTabChange } = renderPager();
    // Pressing the current tab settles immediately and queues runOnJS.
    first();
    jump();
    expect(getFocus()).toBe('nft');
    act(() => jest.runAllTicks());
    expect(onTabChange).toHaveBeenCalledWith('more');
    expect(getFocus()).toBe('nft');
  });
});

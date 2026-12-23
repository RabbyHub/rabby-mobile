import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { View } from 'react-native';
import { render } from '@testing-library/react-native';
import { Gesture } from 'react-native-gesture-handler';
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
const isShown = makeMutable(true);

/** Moves one finger through `path` (offsets from where it went down). */
const drag = (path: [dx: number, dy: number][]) => {
  const pan = Gesture.Pan();
  const createPan = jest.spyOn(Gesture, 'Pan').mockReturnValue(pan);
  render(
    <HomeDappDrawerAndroidTabs
      tabs={[{ id: 'all' }, { id: 'defi' }]}
      isShown={isShown}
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

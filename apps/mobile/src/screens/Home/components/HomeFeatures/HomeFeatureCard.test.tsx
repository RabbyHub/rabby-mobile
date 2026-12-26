import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { MultiHomeFeatTitle } from '@/constant/newStyle';
import { useHomeFeatureNewTag } from '../../hooks/useHomeFeatureNewTag';
import {
  HomeFeatureCard,
  useHomeFeatureCardAppearance,
} from './HomeFeatureCard';

jest.mock('@/constant/newStyle', () => ({
  ...jest.requireActual('@/constant/newStyle'),
  HOME_FEATURE_NEW_TAG_CONFIG: {
    Swap: { enableNewTag: true },
    Bridge: { enableNewTag: false },
  },
}));
jest.mock('../../hooks/useHomeFeatureNewTag', () => ({
  useHomeFeatureNewTag: jest.fn(),
}));
jest.mock('@/components/Perf/FastTouchable', () => ({
  FastTouchable: require('react-native').Pressable,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {},
    colors2024: {},
    isLight: true,
    language: 'zh-CN',
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/assets2024/icons/home/IconMoveDownCC.svg', () => () => null);
jest.mock('./constants', () => ({ HOME_FEATURE_LIFT_SCALE: 1.06 }));
jest.mock('./HomeFeatureBadge', () => ({ HomeFeatureBadge: () => null }));
jest.mock('./HomeFeatureLongPressArea', () => ({
  useHomeFeatureLongPressArea: () => null,
}));
jest.mock('../NewTag', () => ({ NewTag: () => null }));

function pressCard(key: MultiHomeFeatTitle, editing = false) {
  const onPress = jest.fn();
  const onMove = jest.fn();
  const markVisited = jest.fn();
  jest
    .mocked(useHomeFeatureNewTag)
    .mockReturnValue({ shouldShowNewTag: true, markVisited });

  function TestCard() {
    const appearance = useHomeFeatureCardAppearance();
    return (
      <HomeFeatureCard
        appearance={appearance}
        item={{ key, title: key, icon: () => null }}
        editing={editing}
        moveDirection="down"
        onPress={onPress}
        onMove={onMove}
        onLongPress={jest.fn()}
        onLongPressEnd={jest.fn()}
      />
    );
  }

  render(<TestCard />);
  fireEvent.press(screen.getByTestId('home-feature-card-' + key));
  return { onPress, onMove, markVisited };
}

describe('HomeFeatureCard', () => {
  beforeEach(() => jest.clearAllMocks());

  it('records a visit after opening a tagged feature', () => {
    const { onPress, markVisited } = pressCard(MultiHomeFeatTitle.Swap);
    expect(useHomeFeatureNewTag).toHaveBeenCalledWith(MultiHomeFeatTitle.Swap);
    expect(onPress).toHaveBeenCalledWith(MultiHomeFeatTitle.Swap);
    expect(markVisited).toHaveBeenCalledTimes(1);
    expect(markVisited.mock.invocationCallOrder[0]).toBeGreaterThan(
      onPress.mock.invocationCallOrder[0],
    );
  });

  it('moves a tagged card without marking it visited while editing', () => {
    const { onMove, onPress, markVisited } = pressCard(
      MultiHomeFeatTitle.Swap,
      true,
    );
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    expect(markVisited).not.toHaveBeenCalled();
  });

  it.each([MultiHomeFeatTitle.Bridge, MultiHomeFeatTitle.Send])(
    'opens %s without subscribing to visits when NEW is disabled or absent',
    key => {
      const { onPress } = pressCard(key);
      expect(useHomeFeatureNewTag).not.toHaveBeenCalled();
      expect(onPress).toHaveBeenCalledWith(key);
    },
  );
});

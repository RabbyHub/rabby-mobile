import { renderHook } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';
import { useValueFromSharedValue } from './reanimated';

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated'),
  // Count React's reads independently of the UI-thread reaction.
  useAnimatedReaction: jest.fn(),
}));

it('reads the initial shared value only once across renders', () => {
  const value = makeMutable(42);
  const read = jest.spyOn(value, 'value', 'get');
  const { result, rerender } = renderHook(() => useValueFromSharedValue(value));
  expect(result.current).toBe(42);
  rerender(undefined);
  expect(read).toHaveBeenCalledTimes(1);
});

export { TouchableOpacity as RNTouchableOpacity } from 'react-native';

import {
  TouchableOpacity as RNGHTouchableOpacity,
  type TouchableOpacityProps as RNGHTouchableOpacityProps,
  Pressable as RNGHPressable,
  type PressableProps as RNGHPressableProps,
  ScrollView as RNGHScrollView,
  RefreshControl as RNGHRefreshControl,
  FlatList as RNGHFlatList,
} from 'react-native-gesture-handler';

export {
  RNGHTouchableOpacity,
  type RNGHTouchableOpacityProps,
  RNGHPressable,
  type RNGHPressableProps,
  RNGHScrollView,
  RNGHRefreshControl,
  RNGHFlatList,
};

export type RNGHScrollViewProps = React.ComponentProps<
  typeof import('react-native-gesture-handler').ScrollView
>;

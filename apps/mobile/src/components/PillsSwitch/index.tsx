import { StyleProp, ViewStyle } from 'react-native';

type Option = {
  key: string;
  label: string;
};

export type PillsSwitchProps<T extends readonly Option[] | Option[]> = {
  value?: T[number]['key'];
  options?: T;
  onTabChange?: (key: T[number]['key']) => any;
  style?: StyleProp<ViewStyle>;
  itemStyle?: StyleProp<ViewStyle>;
};

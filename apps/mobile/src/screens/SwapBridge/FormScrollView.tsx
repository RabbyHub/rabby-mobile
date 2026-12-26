import React from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useKeyboardAccessoryInset } from '@/components/KeyboardAccessory';

type Props = Pick<
  React.ComponentProps<typeof KeyboardAwareScrollView>,
  'style' | 'scrollEnabled' | 'children'
> & {
  paddingTop?: number;
  paddingBottom?: number;
};

// Android publishes keyboard frames to both mounted pages. Only this scroll
// container needs the inset. The forms and their quote sheets can stay put.
export function FormScrollView({
  paddingTop,
  paddingBottom = 0,
  ...props
}: Props) {
  const accessoryInset = useKeyboardAccessoryInset();
  return (
    <KeyboardAwareScrollView
      {...props}
      contentContainerStyle={{
        paddingTop,
        paddingBottom: paddingBottom + accessoryInset,
      }}
      enableOnAndroid
      extraHeight={200}
      keyboardOpeningTime={0}
    />
  );
}

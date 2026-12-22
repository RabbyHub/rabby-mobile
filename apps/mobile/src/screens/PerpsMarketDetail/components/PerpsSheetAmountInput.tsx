import type { TextInput } from '@/components/Typography';
import { PerpsProBottomSheetTextInput } from '@/screens/PerpsPro/components/common/PerpsProBottomSheetTextInput';
import { PerpsProInputAccessory } from '@/screens/PerpsPro/components/common/PerpsProInputAccessory';
import type { PerpsProKeyboardSummary } from '@/screens/PerpsPro/components/common/perpsProKeyboardSession';
import { usePerpsProKeyboardInput } from '@/screens/PerpsPro/components/common/usePerpsProKeyboardInput';
import React, { useImperativeHandle, useRef } from 'react';

type Props = React.ComponentProps<typeof TextInput> & {
  /** Mirrored on the left of Done, e.g. "Margin: $100". */
  summary: PerpsProKeyboardSummary;
};

/** A sheet number field with the shared Perps Done bar above its keyboard. */
export const PerpsSheetAmountInput = React.forwardRef<TextInput, Props>(
  ({ summary, onFocus, onBlur, ...props }, forwardedRef) => {
    const inputRef = useRef<TextInput>(null);
    useImperativeHandle(forwardedRef, () => inputRef.current!);
    const keyboard = usePerpsProKeyboardInput(inputRef, { summary });
    return (
      <>
        <PerpsProBottomSheetTextInput
          {...props}
          ref={inputRef}
          inputAccessoryViewID={keyboard.inputAccessoryViewID}
          onFocus={event => {
            keyboard.onFocus();
            onFocus?.(event);
          }}
          onBlur={event => {
            keyboard.onBlur();
            onBlur?.(event);
          }}
        />
        <PerpsProInputAccessory nativeID={keyboard.inputAccessoryViewID} />
      </>
    );
  },
);

PerpsSheetAmountInput.displayName = 'PerpsSheetAmountInput';

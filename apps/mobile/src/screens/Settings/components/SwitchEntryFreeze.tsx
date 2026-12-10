import React from 'react';

import { AppSwitch2024 } from '@/components/customized/Switch2024';
import {
  setEntryFreezeEnabled,
  useEntryFreezeEnabled,
} from '@/store/entryFreeze';

export function SwitchEntryFreeze(
  props: React.ComponentProps<typeof AppSwitch2024>,
) {
  const enabled = useEntryFreezeEnabled();

  return (
    <AppSwitch2024
      {...props}
      circleSize={20}
      value={enabled}
      onValueChange={nextValue => {
        setEntryFreezeEnabled(nextValue);
      }}
    />
  );
}

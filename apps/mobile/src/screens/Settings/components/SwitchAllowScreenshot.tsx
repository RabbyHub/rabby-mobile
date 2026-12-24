import React, { type Ref, useImperativeHandle, useCallback } from 'react';

import { AppSwitch, SwitchToggleType } from '@/components';
import { useTheme2024 } from '@/hooks/theme';
import { useForceAllowScreenshot } from '@/hooks/appSettings';
import { IS_IOS } from '@/core/native/utils';
import { Alert } from 'react-native';

export const SwitchAllowScreenshot = ({
  ref,
  ...props
}: React.ComponentProps<typeof AppSwitch> & {
  ref?: Ref<SwitchToggleType>;
}) => {
  const { forceAllowScreenshot, setAllowScreenshot } =
    useForceAllowScreenshot();
  const { colors2024, classicalColors: colors } = useTheme2024();

  const handleToggle = useCallback(
    (value?: boolean) => {
      setAllowScreenshot(prev => value ?? !prev);
      if (IS_IOS) {
        Alert.alert(
          `Restart required`,
          `Please restart the app for the changes to take effect`,
        );
      }
    },
    [setAllowScreenshot],
  );

  useImperativeHandle(ref, () => ({
    toggle: (enabled?: boolean) => {
      handleToggle(enabled);
    },
  }));

  return (
    <AppSwitch
      {...props}
      value={!!forceAllowScreenshot}
      changeValueImmediately={false}
      onValueChange={() => {
        handleToggle(!forceAllowScreenshot);
      }}
      circleSize={20}
      backgroundActive={colors['green-default']}
      circleBorderActiveColor={colors['green-default']}
    />
  );
};

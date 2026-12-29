import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import { RabbySwitch, SwitchProps } from '@/components/Switch/Switch';

export const AppSwitch = (props: SwitchProps) => {
  const { colors2024, classicalColors: colors } = useTheme2024();
  return (
    <RabbySwitch
      circleSize={18}
      renderActiveText={false}
      renderInActiveText={false}
      circleActiveColor={colors2024['neutral-title-2']}
      circleInActiveColor={colors2024['neutral-title-2']}
      backgroundActive={colors['blue-default']}
      backgroundInactive={colors['neutral-line']}
      circleBorderWidth={1}
      circleBorderActiveColor={colors['blue-default']}
      circleBorderInactiveColor={colors['neutral-line']}
      {...props}
    />
  );
};

export type SwitchToggleType = {
  toggle: (enabled?: boolean) => void;
};

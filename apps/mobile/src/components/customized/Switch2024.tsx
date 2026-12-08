import { useThemeTurbo } from '@/hooks/theme';
import React from 'react';
import { RabbySwitch, SwitchProps } from '@/components/Switch/Switch';

export const AppSwitch2024 = (props: SwitchProps) => {
  const { colorsTurbo } = useThemeTurbo();

  return (
    <RabbySwitch
      circleSize={22}
      renderActiveText={false}
      renderInActiveText={false}
      circleActiveColor="rgba(255, 255, 255, 1)"
      circleInActiveColor="rgba(255, 255, 255, 1)"
      backgroundActive={colorsTurbo['brand-default']}
      backgroundInactive={colorsTurbo['neutral-line']}
      barHeight={24}
      circleBorderWidth={2}
      circleBorderActiveColor={colorsTurbo['brand-default']}
      circleBorderInactiveColor={colorsTurbo['neutral-line']}
      {...props}
    />
  );
};

export type SwitchToggleType = {
  toggle: (enabled?: boolean) => void;
};

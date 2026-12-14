import { ThemeColorsTurbo } from '@/constant/theme';
import { HF_COLOR_BAD_THRESHOLD, HF_COLOR_GOOD_THRESHOLD } from './constant';

export const getHealthStatusColor = (healthFactor: number) => {
  if (healthFactor === undefined || healthFactor < 0) {
    return {
      color: 'transparent',
      backgroundColor: 'transparent',
    };
  }
  if (healthFactor < HF_COLOR_BAD_THRESHOLD) {
    return {
      color: ThemeColorsTurbo.light['red-default'],
      backgroundColor: ThemeColorsTurbo.light['red-light-1'],
    };
  }
  if (healthFactor < HF_COLOR_GOOD_THRESHOLD) {
    return {
      color: ThemeColorsTurbo.light['orange-default'],
      backgroundColor: ThemeColorsTurbo.light['orange-light-1'],
    };
  }
  return {
    color: ThemeColorsTurbo.light['green-default'],
    backgroundColor: ThemeColorsTurbo.light['green-light-1'],
  };
};

export const isHFEmpty = (healthFactor?: number) => {
  return !healthFactor || healthFactor <= 0;
};

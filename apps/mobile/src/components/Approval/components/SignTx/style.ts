import { AppColors2024Variants } from '@/constant/theme';
import { StyleSheet } from 'react-native';

export const getStyles = (colors2024: AppColors2024Variants) =>
  StyleSheet.create({
    wrapper: {
      backgroundColor: colors2024['neutral-bg-1'],
      height: '100%',
      position: 'relative',
    },
    refreshProgress: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 2,
    },
    approvalTx: {
      paddingHorizontal: 15,
      flex: 1,
    },
    placeholder: {
      height: 18,
    },
  });

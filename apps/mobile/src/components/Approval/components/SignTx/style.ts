import { AppColorsTurboVariants } from '@/constant/theme';
import { StyleSheet } from 'react-native';

export const getStyles = (colorsTurbo: AppColorsTurboVariants) =>
  StyleSheet.create({
    wrapper: {
      backgroundColor: colorsTurbo['neutral-bg-1'],
      height: '100%',
      position: 'relative',
    },
    approvalTx: {
      paddingHorizontal: 15,
      flex: 1,
    },
    placeholder: {
      height: 18,
    },
  });

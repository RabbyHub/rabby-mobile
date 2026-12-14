import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { View } from 'react-native';
import ArrowSwapSVG from '@/assets2024/icons/common/arrow-swap-cc.svg';

interface Props {
  leftIcon: React.ReactNode;
  rightIcon: React.ReactNode;
}

export const ExchangeIcon: React.FC<Props> = ({ leftIcon, rightIcon }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.container}>
      <View style={styles.leftIcon}>{leftIcon}</View>
      <View style={styles.rightIcon}>{rightIcon}</View>
      <ArrowSwapSVG
        style={styles.arrow}
        color={colorsTurbo['neutral-secondary']}
      />
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    width: 46,
    height: 46,
  },
  leftIcon: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: 30,
    borderCurve: 'continuous',
  },
  rightIcon: {
    borderWidth: 2,
    borderColor: colorsTurbo['neutral-bg-1'],
    position: 'absolute',
    right: -2,
    bottom: -3,
    borderRadius: 40,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  arrow: {
    position: 'absolute',
    top: 2,
    right: 2,
  },
}));

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Skeleton } from '@rneui/themed';
import { View, ViewProps } from 'react-native';
import { LoadingLinear } from './LoadingLinear';

export const CurveLoader = ({ style, ...viewProps }: ViewProps) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <View {...viewProps} style={[styles.wrapper, style]}>
      <Skeleton
        width={'100%'}
        height={80}
        style={styles.skeleton}
        LinearGradientComponent={LoadingLinear}
      />
      {/* <Text style={styles.text}>Data preparing, please wait</Text> */}
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  wrapper: {
    height: 115,
    paddingTop: 8,
  },
  skeleton: {
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  text: {
    marginTop: 20,
    fontSize: 13,
    color: colorsTurbo['neutral-foot'],
    textAlign: 'center',
  },
}));

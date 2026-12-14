import { TextStyle } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Text } from '@/components/Typography';

export default function HeaderTitleText2024({
  children,
  style,
}: React.PropsWithChildren<{ style?: TextStyle }>) {
  const { styles } = useThemeTurbo({ getStyle });
  return <Text style={[styles.title, style]}>{children}</Text>;
}

const getStyle = createGetStylesTurbo(ctx => {
  return {
    title: {
      color: ctx.colorsTurbo['neutral-title-1'],
      fontWeight: '800',
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
    },
  };
});

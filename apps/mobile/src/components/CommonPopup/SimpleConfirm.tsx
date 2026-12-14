import { View } from 'react-native';

import { useThemeStylesOld } from '@/hooks/theme';
import { createGetStylesOld } from '@/utils/styles';
import AutoLockView from '../AutoLockView';
import { Text } from '@/components/Typography';

export default function SimpleConfirmInner({ title }: { title: string }) {
  const { styles } = useThemeStylesOld(getStyles);

  return (
    <AutoLockView style={styles.container}>
      <Text style={styles.title}>{title}</Text>
    </AutoLockView>
  );
}

const getStyles = createGetStylesOld(colors => {
  return {
    container: {
      flex: 1,
      paddingTop: 20,
    },
    title: {
      color: colors['neutral-title1'],
      textAlign: 'center',
      fontSize: 24,
      fontStyle: 'normal',
      fontWeight: '500',
    },
  };
});

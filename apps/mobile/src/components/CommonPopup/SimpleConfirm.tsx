import { View } from 'react-native';

import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import AutoLockView from '../AutoLockView';
import { Text } from '@/components/Typography';

export default function SimpleConfirmInner({ title }: { title: string }) {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <AutoLockView style={styles.container}>
      <Text style={styles.title}>{title}</Text>
    </AutoLockView>
  );
}

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      container: {
        flex: 1,
        paddingTop: 20,
      },
      title: {
        color: colors2024['neutral-title-1'],
        textAlign: 'center',
        fontSize: 24,
        fontStyle: 'normal',
        fontWeight: '500',
      },
    };
  },
);

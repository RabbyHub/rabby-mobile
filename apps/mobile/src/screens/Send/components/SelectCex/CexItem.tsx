import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Image, Pressable, View } from 'react-native';
import { Text } from '@/components/Typography';

interface IProps {
  name: string;
  id: string;
  logo_url: string;
  onPress: () => void;
}
export const CexItem = ({ name, onPress, logo_url }: IProps) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <Pressable onPress={onPress} style={styles.container}>
      <View>
        <Image
          source={{
            uri: logo_url,
          }}
          style={styles.logo}
        />
      </View>
      <Text style={styles.name}>{name}</Text>
    </Pressable>
  );
};
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  logo: { borderRadius: 12, borderCurve: 'continuous', width: 46, height: 46 },
  name: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
}));

import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { Text } from '@/components/Typography';

export default function Permit2Badge({ style }: RNViewProps) {
  const { styles } = useTheme2024({ getStyle: permit2BadgeStyles });

  return (
    <Text
      style={[styles.permit2Badge, style]}
      ellipsizeMode="tail"
      numberOfLines={1}>
      Via Permit2
    </Text>
  );
}

const permit2BadgeStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      permit2Badge: {
        borderRadius: 2,
        borderCurve: 'continuous',
        borderStyle: 'solid',
        borderColor: colors['neutral-line'],
        borderWidth: 0.5,
        paddingVertical: 1,
        paddingHorizontal: 4,
        fontSize: 12,
        fontWeight: '400',
        color: colors2024['neutral-foot'],
      },
    };
  },
);

import { Card } from '@/components2024/Card';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { View } from 'react-native';
import { Text } from '@/components/Typography';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  root: {
    paddingVertical: 26,
  },
  empty: {
    borderRadius: 12,
    borderCurve: 'continuous',
    borderColor: colorsTurbo['brand-light-1'],
    borderWidth: 1,
    paddingVertical: 5,
    width: 112,
    paddingLeft: 5,
    flexDirection: 'row',
    gap: 6,
  },
  emptyCircle: {
    width: 22,
    height: 22,
    borderRadius: 17,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['brand-disable'],
  },
  emptyLine1: {
    marginTop: 4,
    width: 25,
    height: 5,
    backgroundColor: colorsTurbo['brand-light-2'],
    borderRadius: 5,
    borderCurve: 'continuous',
  },
  emptyLine2: {
    marginTop: 5,
    width: 38,
    height: 5,
    backgroundColor: colorsTurbo['brand-light-1'],
    borderRadius: 5,
    borderCurve: 'continuous',
  },
  text: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    color: colorsTurbo['neutral-info'],
    textAlign: 'center',
    lineHeight: 20,
  },
}));

export const AddressEmptyContainer = () => {
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <Card style={styles.root}>
      <View style={styles.empty}>
        <View style={styles.emptyCircle} />
        <View>
          <View style={styles.emptyLine1} />
          <View style={styles.emptyLine2} />
        </View>
      </View>
      <Text style={styles.text}>No Address Now</Text>
    </Card>
  );
};

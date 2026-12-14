import { ThemeColorsTurbo } from '@/constant/theme';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import dayjs from 'dayjs';
import { View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { Text } from '@/components/Typography';

export type TabKey = (typeof TIME_TAB_LIST)[number]['key'];

export const TIME_TAB_LIST = [
  {
    label: '24h',
    key: '24h' as const,
    value: [0, dayjs()],
  },
  {
    label: '1 Week',
    key: '1W' as const,
    value: [dayjs().add(-7, 'd'), dayjs()],
  },
  {
    label: '1 Month',
    key: '1M' as const,
    value: [dayjs().add(-1, 'month'), dayjs()],
  },
  {
    label: '1 Year',
    key: '1Y' as const,
    value: [dayjs().add(-1, 'year'), dayjs()],
  },
].map(item => {
  const v0 = item.value[0];
  const v1 = item.value[1];

  return {
    ...item,
    value: [
      typeof v0 === 'number' ? v0 : v0.utcOffset(0).startOf('day').unix(),
      typeof v1 === 'number' ? v1 : v1.utcOffset(0).startOf('day').unix(),
    ],
  };
});

export const REAL_TIME_TAB_LIST: TabKey[] = ['24h', '1W'];

export const TimeTab = ({
  activeKey,
  onPress,
}: {
  activeKey: TabKey;
  onPress: (key: TabKey) => void;
}) => {
  const { styles } = useThemeTurbo({
    getStyle,
  });

  return (
    <View style={styles.listContainer}>
      {TIME_TAB_LIST.map(item => {
        const isActive = item.key === activeKey;
        return (
          <TouchableOpacity
            key={item.key}
            onPress={() => {
              onPress?.(item.key);
            }}>
            <View style={[styles.item, isActive ? styles.itemActive : null]}>
              <Text
                style={[styles.itemText, isActive ? styles.activeText : null]}>
                {item.label}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  listContainer: {
    width: '100%',
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  item: {},
  itemText: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
  },
  activeText: {
    color: isLight ? '#fff' : '#192945',
    fontWeight: '700',
  },
  itemActive: {
    backgroundColor: isLight
      ? ThemeColorsTurbo.dark['neutral-bg-1']
      : ThemeColorsTurbo.light['neutral-bg-1'],
    paddingHorizontal: 13.5,
    paddingVertical: 5,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
}));

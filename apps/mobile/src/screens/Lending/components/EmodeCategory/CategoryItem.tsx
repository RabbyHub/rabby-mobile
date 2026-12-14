import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Tip } from '@/components/Tip';
import { createGetStylesTurbo } from '@/utils/styles';
import { useGetBinaryMode, useThemeTurbo } from '@/hooks/theme';
import TouchableView from '@/components/Touchable/TouchableView';
import { formatPercent } from '@/screens/TokenDetail/util';
import { Text } from '@/components/Typography';

export default function CategoryItem({
  title,
  available,
  ltv,
  style,
  isSelected,
  onPress,
}: RNViewProps & {
  title: string;
  available?: boolean;
  isSelected?: boolean;
  ltv?: string;
  onPress?(): void;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const isDark = useGetBinaryMode() === 'dark';
  return (
    <TouchableView
      style={[
        styles.container,
        {
          backgroundColor: isDark
            ? colorsTurbo['neutral-bg-2']
            : colorsTurbo['neutral-bg-1'],
        },
        isSelected && styles.isSelected,
        style,
      ]}
      onPress={() => {
        onPress?.();
      }}>
      <View style={styles.contentContainer}>
        <View style={styles.leftBasic}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.nameText, !available && styles.unavailableText]}>
            {title}
          </Text>
        </View>
        {!available ? (
          <Tip content={t('page.Lending.manageEmode.unavailableTips')}>
            <View style={styles.rightArea}>
              <Text style={styles.unavailableTag}>
                {t('page.Lending.manageEmode.unavailable')}
              </Text>
            </View>
          </Tip>
        ) : (
          <Text style={styles.ltvText}>
            {formatPercent(Number(ltv || 0) / 10000)}
          </Text>
        )}
      </View>
    </TouchableView>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 12,
    height: 68,
    paddingTop: 16,
    paddingBottom: 16,
    paddingLeft: 12,
    paddingRight: 12,
    marginBottom: 8,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  isSelected: {
    backgroundColor: colorsTurbo['brand-light-1'],
    borderColor: colorsTurbo['brand-light-2'],
  },
  contentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
  },
  leftBasic: {
    flexDirection: 'column',
    flex: 1,
  },
  nameText: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  unavailableText: {
    color: colorsTurbo['neutral-info'],
    fontWeight: '500',
  },
  rightArea: {},
  unavailableTag: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  ltvText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
}));

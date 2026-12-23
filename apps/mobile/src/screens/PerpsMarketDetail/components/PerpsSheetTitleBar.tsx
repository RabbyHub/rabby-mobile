import RcHeaderBack from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

/** Title of a Simple sheet opened from another one, with Back on its left. */
export const PerpsSheetTitleBar: React.FC<{
  title: string;
  onBack: () => void;
  /** Set while submitting: leaving would not withdraw the request. */
  backDisabled?: boolean;
  backTestID?: string;
}> = ({ title, onBack, backDisabled = false, backTestID }) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <TouchableOpacity
        accessibilityLabel={t('global.back')}
        accessibilityRole="button"
        disabled={backDisabled}
        hitSlop={12}
        onPress={onBack}
        style={[styles.back, backDisabled && styles.backDisabled]}
        testID={backTestID}>
        <RcHeaderBack
          color={colors2024['neutral-title-1']}
          height={24}
          style={styles.backIcon}
          width={24}
        />
      </TouchableOpacity>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: { width: '100%', minHeight: 24, justifyContent: 'center' },
  back: { position: 'absolute', left: 0, top: 0, zIndex: 1 },
  backDisabled: { opacity: 0.5 },
  // The shared vector points right; the page header mirrors it the same way.
  backIcon: { transform: [{ rotate: '180deg' }] },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
    paddingHorizontal: 32,
    textAlign: 'center',
  },
}));

import { FooterButton } from '@/components/FooterButton/FooterButton';
import { useApproval } from '@/hooks/useApproval';
import { createGetStyles2024 } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import ImgWarning from '@/assets/icons/swap/warn.svg';
import { Text } from '@/components/Typography';

export const EIP7702Warning = () => {
  const [, , rejectApproval] = useApproval();
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle: getStyle });
  const onCancel = () => {
    rejectApproval('User rejected the request.');
  };

  return (
    <View style={styles.root}>
      <View style={styles.main}>
        <ImgWarning width={52} height={52} />
        <Text style={styles.text}>{t('page.eip7702.alert')}</Text>
      </View>

      <FooterButton title={t('global.cancel')} onPress={onCancel} />
    </View>
  );
};

const getStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      root: {
        height: '100%',
      },
      main: {
        flex: 1,
        paddingHorizontal: 15,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors['neutral-bg-4'],
        gap: 16,
      },
      text: {
        fontSize: 17,
        color: colors2024['neutral-title-1'],
        textAlign: 'center',
        fontWeight: '500',
        lineHeight: 22,
      },
    };
  },
);

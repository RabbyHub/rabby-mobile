import { createGetStylesTurbo } from '@/utils/styles';
import { View } from 'react-native';
import IconPhone from '@/assets2024/icons/sync-extension/phone.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { useTranslation } from 'react-i18next';
import React from 'react';
import { Text } from '@/components/Typography';

export const SyncExtensionHeader = ({
  type,
  newUser,
}: {
  type: 'verify' | 'imported';
  newUser?: boolean;
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const isImported = type === 'imported';

  const title = React.useMemo(
    () =>
      isImported
        ? t('page.syncExtension.imported')
        : t('page.syncExtension.verifyWithPassword'),
    [isImported, t],
  );

  const tips = React.useMemo(
    () =>
      isImported
        ? t('page.syncExtension.importedTips')
        : newUser
        ? t('page.syncExtension.newUserVerify')
        : t('page.syncExtension.verifyTips'),
    [isImported, newUser, t],
  );
  return (
    <View>
      <IconPhone style={styles.logoBox} />
      <Text style={[styles.title]}>{title}</Text>
      <Text style={styles.tips}>{tips}</Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(ctx => ({
  logoBox: {
    width: 60,
    height: 60,
    alignSelf: 'center',
  },
  title: {
    color: ctx.colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontStyle: 'normal',
    fontWeight: '800',
    lineHeight: 24,
    marginTop: 12,
    marginBottom: 8,
  },
  tips: {
    color: ctx.colorsTurbo['neutral-secondary'],
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    fontStyle: 'normal',
    fontWeight: '400',
    lineHeight: 22,
  },
}));

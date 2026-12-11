import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { Button } from '../Button';
import AutoLockView from '@/components/AutoLockView';
import RcLpTokenIcon from '@/assets2024/icons/home/RcLpTokenIcon.svg';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

export const LpTokenDescription: React.FC<{
  protocolId: string;
  onClose: () => void;
}> = ({ protocolId, onClose }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <AutoLockView as="View" style={styles.container}>
      <View>
        <RcLpTokenIcon
          width={24}
          height={24}
          color={colorsTurbo['neutral-secondary']}
        />
      </View>
      <Text style={styles.title}>
        {t('component.lpTokenModal.desc', { protocolId })}
      </Text>
      <Button
        containerStyle={styles.button}
        title={t('global.GotIt')}
        onPress={onClose}
      />
    </AutoLockView>
  );
};
const getStyles = createGetStylesTurbo(ctx => ({
  container: {
    paddingHorizontal: 25,
    height: '100%',
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
  },
  title: {
    color: ctx.colorsTurbo['neutral-title-1'],
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 12,
    fontFamily: 'SF Pro Rounded',
    paddingHorizontal: 5,
  },
  button: {
    position: 'absolute',
    bottom: 56,
    width: '100%',
  },
}));

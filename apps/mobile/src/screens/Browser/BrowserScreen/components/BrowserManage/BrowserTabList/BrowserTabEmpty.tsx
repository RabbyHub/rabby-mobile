import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import RcIconEmpty from '@/assets/icons/dapp/dapp-history-empty.svg';
import RcIconEmptyDark from '@/assets/icons/dapp/dapp-history-empty-dark.svg';
import { IS_IOS } from '@/core/native/utils';
import { RcIconDynamicArrowCC } from '@/assets/icons/dapp';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

export const BrowserTabEmpty = () => {
  const { styles, isLight, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.empty}>
      <View style={styles.emptyContent}>
        {isLight ? (
          <RcIconEmpty style={styles.emptyIcon} />
        ) : (
          <RcIconEmptyDark style={styles.emptyIcon} />
        )}
        <Text style={styles.emptyTitle}>
          {t('page.browserManage.BrowserTabList.emptyTitle')}
        </Text>
        <Text style={styles.emptyText}>
          {t('page.browserManage.BrowserTabList.emptyDesc')}
        </Text>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
  },
  emptyContent: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
  },
  emptyIcon: {
    width: 163,
    height: 126,
  },
  emptyTitle: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
}));

import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { RcIconHistoryCC } from '@/assets2024/icons/browser';
import { AutoFitCenterHeader } from '@/components/AutoFitCenterHeader';
import { Text } from '@/components/Typography';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { useTheme2024 } from '@/hooks/theme';
import { HistoryHeaderTitle } from '@/screens/Transaction/components/HistoryHeaderTitle';
import { HISTORY_LIST_TITLE } from '@/screens/Transaction/historyListTitle';
import { createGetStyles2024 } from '@/utils/styles';
import { BrowserHistoryCloseButton } from './BrowserHistoryCloseButton';

/**
 * Shown when the dapp has no connected wallet. It never falls back to a wallet
 * picked elsewhere in the app.
 */
export function BrowserHistoryNotConnected({
  onClose,
}: {
  onClose: () => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <AutoFitCenterHeader
        title={HISTORY_LIST_TITLE}
        titleNode={
          <View style={styles.headerTitle}>
            <HistoryHeaderTitle>{HISTORY_LIST_TITLE}</HistoryHeaderTitle>
          </View>
        }
        leftSlot={<BrowserHistoryCloseButton onPress={onClose} />}
      />
      <View style={styles.body}>
        <RcIconHistoryCC
          width={48}
          height={48}
          color={colors2024['neutral-secondary']}
        />
        <Text style={styles.title}>
          {t('page.browser.history.notConnectedTitle')}
        </Text>
        <Text style={styles.desc}>
          {t('page.browser.history.notConnectedDesc')}
        </Text>
      </View>
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flex: 1,
  },
  headerTitle: {
    alignItems: 'center',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    // Sits above the optical centre, as the list's own empty state does.
    paddingBottom: 200,
  },
  title: {
    ...RoundedFontStyles.heavy,
    marginTop: 22,
    fontSize: 18,
    lineHeight: 24,
    textAlign: 'center',
    color: colors2024['neutral-title-1'],
  },
  desc: {
    marginTop: 6,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
    color: colors2024['neutral-secondary'],
  },
}));

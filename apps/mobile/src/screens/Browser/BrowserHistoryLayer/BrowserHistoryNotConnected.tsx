import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AutoFitCenterHeader } from '@/components/AutoFitCenterHeader';
import { Empty } from '@/screens/Transaction/components/Empty';
import { HistoryHeaderTitle } from '@/screens/Transaction/components/HistoryHeaderTitle';
import { HISTORY_LIST_TITLE } from '@/screens/Transaction/historyListTitle';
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
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();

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
      {/* A scroll view with the bottom inset, like the history list: Empty takes
          80% of the content's height there, which sets how high it sits. */}
      <ScrollView alwaysBounceVertical={false}>
        <Empty title={t('page.browser.history.notConnected')} />
        <View style={{ height: bottom }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerTitle: {
    alignItems: 'center',
  },
});

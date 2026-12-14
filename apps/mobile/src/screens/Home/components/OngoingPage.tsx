import React from 'react';
import { FlatList, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { TabsScrollView } from '@/components/customized/react-native-collapsible-tab-view/ScrollView';
import { Text } from '@/components/Typography';
import { getHomeBottomBarSpace } from '@/constant/layout';
import type { Tab } from '@/core/services/browserService';
import { browserApis, useOngoingBrowserTabs } from '@/hooks/browser/useBrowser';
import { useTheme2024 } from '@/hooks/theme';
import { BrowserTabCard } from '@/screens/Browser/BrowserScreen/components/BrowserManage/BrowserTabList/BrowserTabCard';
import { PerpsMultiAssetPosition } from '@/screens/Perps/components/PerpsMultiAssetPosition';
import { createGetStyles2024 } from '@/utils/styles';

const tabKey = (tab: Tab) => tab.id;
const openTab = (tab: Tab) => browserApis.switchToTab(tab.id);

function OngoingDappWindows() {
  const { styles } = useTheme2024({ getStyle });
  const { displayedTabs, activeTabId } = useOngoingBrowserTabs();

  if (!displayedTabs.length) {
    return null;
  }

  const closeTab = (tab: Tab) => {
    if (displayedTabs.length === 1) {
      browserApis.setPartialBrowserState({ isShowBrowser: false });
    }
    browserApis.closeTab(tab.id);
  };

  // Only the outer vertical list should register with the Home pager.
  return (
    <FlatList
      horizontal
      data={displayedTabs}
      extraData={activeTabId}
      keyExtractor={tabKey}
      showsHorizontalScrollIndicator={false}
      initialNumToRender={3}
      windowSize={3}
      contentContainerStyle={styles.dappCardsContent}
      renderItem={({ item }) => (
        <View style={styles.dappCardSlot}>
          <BrowserTabCard
            tab={item}
            isActive={activeTabId === item.id}
            onPress={openTab}
            onPressClose={closeTab}
          />
        </View>
      )}
    />
  );
}

export const OngoingPage = React.memo(function OngoingPage() {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <TabsScrollView
      bounces={false}
      style={styles.scroll}
      contentContainerStyle={styles.content}>
      <Text style={styles.title}>{t('page.ongoing.title')}</Text>
      <PerpsMultiAssetPosition />
      <OngoingDappWindows />
    </TabsScrollView>
  );
});

const getStyle = createGetStyles2024(({ colors2024, safeAreaInsets }) => ({
  scroll: {
    backgroundColor: colors2024['neutral-bg-2'],
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: getHomeBottomBarSpace(safeAreaInsets.bottom),
    gap: 12,
  },
  title: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
  },
  dappCardsContent: {
    gap: 12,
    paddingRight: 16,
  },
  dappCardSlot: {
    width: 168,
  },
}));

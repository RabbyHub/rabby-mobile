import React from 'react';
import { View, type ViewProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import EmptyDapp from '@/assets2024/icons/home/ongoing/empty-dapp.svg';
import EmptyDappDark from '@/assets2024/icons/home/ongoing/empty-dapp-dark.svg';
import EmptyPerps from '@/assets2024/icons/home/ongoing/empty-perps.svg';
import PositionPreview from '@/assets2024/icons/home/ongoing/position-preview-cc.svg';
import WindowPreview from '@/assets2024/icons/home/ongoing/window-preview-cc.svg';
import WindowPreviewDark from '@/assets2024/icons/home/ongoing/window-preview-dark-cc.svg';
import { TabsFlatList } from '@/components/customized/react-native-collapsible-tab-view/FlatList';
import { Text } from '@/components/Typography';
import { getHomeBottomBarSpace } from '@/constant/layout';
import type { Tab } from '@/core/services/browserService';
import { browserApis, useOngoingBrowserTabs } from '@/hooks/browser/useBrowser';
import { useTheme2024 } from '@/hooks/theme';
import { BrowserTabCard } from '@/screens/Browser/BrowserScreen/components/BrowserManage/BrowserTabList/BrowserTabCard';
import {
  PerpsMultiAssetPosition,
  useHasHomePerpsPositions,
} from '@/screens/Perps/components/PerpsMultiAssetPosition';
import { createGetStyles2024 } from '@/utils/styles';

const tabKey = (tab: Tab) => tab.id;
const openTab = (tab: Tab) => browserApis.switchToTab(tab.id);
const closeTab = (tab: Tab) => browserApis.closeTab(tab.id);

function EmptyCard({
  illustration,
  description,
  style,
  children,
}: React.PropsWithChildren<{
  illustration: React.ReactNode;
  description: string;
  style?: ViewProps['style'];
}>) {
  const { styles } = useTheme2024({ getStyle });
  return (
    <View style={[styles.emptyCard, style]} pointerEvents="none">
      {illustration}
      <Text style={styles.description}>{description}</Text>
      {children}
    </View>
  );
}

const EmptyDappWindows = React.memo(function EmptyDappWindows() {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const Illustration = isLight ? EmptyDapp : EmptyDappDark;
  const Window = isLight ? WindowPreview : WindowPreviewDark;
  return (
    <EmptyCard
      style={styles.emptyWindows}
      description={t('page.ongoing.emptyDapps')}
      illustration={
        <Illustration
          width={98}
          height={79}
          color={isLight ? '#577CFF' : '#7489FF'}
        />
      }>
      <View style={styles.windowRow}>
        {[0, 1].map(index => (
          <View key={index} style={styles.windowPreview}>
            <Window
              width="100%"
              height="100%"
              color={colors2024['neutral-secondary']}
            />
          </View>
        ))}
      </View>
    </EmptyCard>
  );
});

const OngoingHeader = React.memo(function OngoingHeader() {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const hasPositions = useHasHomePerpsPositions();

  return (
    <View style={styles.header}>
      <Text style={styles.title}>{t('page.ongoing.title')}</Text>
      {hasPositions ? (
        <PerpsMultiAssetPosition />
      ) : (
        <EmptyCard
          illustration={<EmptyPerps width={98} height={79} />}
          description={t('page.ongoing.emptyPositions')}>
          <View style={styles.positionPreview}>
            <PositionPreview
              width="100%"
              height="100%"
              color={colors2024['neutral-info']}
              fill={colors2024[isLight ? 'neutral-bg-5' : 'neutral-bg-4']}
            />
          </View>
        </EmptyCard>
      )}
    </View>
  );
});

export const OngoingPage = React.memo(function OngoingPage() {
  const { styles } = useTheme2024({ getStyle });
  const { displayedTabs } = useOngoingBrowserTabs();

  return (
    <TabsFlatList<Tab>
      data={displayedTabs}
      keyExtractor={tabKey}
      numColumns={2}
      ListHeaderComponent={OngoingHeader}
      ListEmptyComponent={EmptyDappWindows}
      initialNumToRender={3}
      windowSize={3}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.content}
      renderItem={({ item, index }) => (
        <View style={index % 2 === 0 ? styles.leftCard : styles.rightCard}>
          <BrowserTabCard
            tab={item}
            onPress={openTab}
            onPressClose={closeTab}
          />
        </View>
      )}
    />
  );
});

const getStyle = createGetStyles2024(
  ({ colors2024, isLight, safeAreaInsets }) => ({
    scroll: {
      backgroundColor: colors2024[isLight ? 'neutral-bg-2' : 'neutral-bg-1'],
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: getHomeBottomBarSpace(safeAreaInsets.bottom),
    },
    header: {
      gap: 12,
    },
    title: {
      marginHorizontal: 4,
      color: colors2024['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '700',
    },
    emptyCard: {
      paddingHorizontal: 12,
      paddingVertical: 14,
      alignItems: 'center',
      gap: 16,
      borderRadius: 16,
      backgroundColor: colors2024[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
    },
    description: {
      fontFamily: 'SF Pro Rounded',
      fontWeight: '400',
      fontSize: 14,
      lineHeight: 18,
      textAlign: 'center',
      color: colors2024['neutral-secondary'],
    },
    positionPreview: {
      width: '100%',
      aspectRatio: 354 / 118,
      borderRadius: 16,
      backgroundColor: colors2024[isLight ? 'neutral-bg-1' : 'neutral-bg-5'],
      borderWidth: isLight ? 1 : 0,
      borderColor: colors2024['neutral-bg-5'],
    },
    emptyWindows: {
      marginTop: 12,
    },
    windowRow: {
      width: '100%',
      flexDirection: 'row',
      gap: 12,
    },
    windowPreview: {
      flex: 1,
      aspectRatio: 171 / 217,
    },
    leftCard: {
      width: '50%',
      paddingRight: 6,
      marginTop: 12,
    },
    rightCard: {
      width: '50%',
      paddingLeft: 6,
      marginTop: 12,
    },
  }),
);

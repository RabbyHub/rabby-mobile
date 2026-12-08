import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';

import { RcIconDynamicArrowDownCC } from '@/assets/icons/dapp';
import RcIconEmptyDark from '@/assets/icons/dapp/dapp-history-empty-dark.svg';
import RcIconEmpty from '@/assets/icons/dapp/dapp-history-empty.svg';
import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import { DappIcon } from '@/screens/Dapps/components/DappIcon';
import dayjs from 'dayjs';
import { BrowserSiteCard } from '@/screens/Browser/components/BrowserSiteCard';
import { Text } from '@/components/Typography';

export function BrowserRecent({
  onPress,
  list,
}: {
  onPress?(dapp: DappInfo): void;
  isInBottomSheet?: boolean;
  list?: DappInfo[];
}) {
  const { colorsTurbo, styles, isLight } = useThemeTurbo({
    getStyle,
  });

  const { t } = useTranslation();

  const filteredList = useMemo(() => {
    return (list || []).slice(0, 3);
  }, [list]);

  if (!list?.length) {
    return (
      <View>
        <View style={styles.header}>
          <Text style={styles.title}>
            {t('page.browser.BrowserSearch.recent')}
          </Text>
        </View>
        <View style={styles.empty}>
          <View style={styles.emptyContent}>
            {isLight ? (
              <RcIconEmpty style={styles.emptyIcon} />
            ) : (
              <RcIconEmptyDark style={styles.emptyIcon} />
            )}
            <Text style={styles.emptyText}>
              {t('page.browser.BrowserSearch.recentEmpty')}
            </Text>
          </View>
          <RcIconDynamicArrowDownCC color={colorsTurbo['neutral-line']} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>
          {t('page.browser.BrowserSearch.recent')}
        </Text>
      </View>
      <View style={styles.grid}>
        {filteredList.map(item => (
          <BrowserSiteCard
            data={item}
            onPress={onPress}
            key={item.url || item.origin}
          />
        ))}
      </View>
    </View>
  );
}
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flex: 1,
    backgroundColor: colorsTurbo['neutral-bg-0'],
  },
  list: {
    paddingHorizontal: 20,
  },
  header: {
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '800',
  },

  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
    paddingTop: 32,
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
  emptyText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-info'],
    textAlign: 'center',
  },

  grid: {
    flexDirection: 'column',
    gap: 8,
    width: '100%',
  },
  gridItem: {
    gap: 6,
    justifyContent: 'center',
    alignItems: 'center',
    width: '25%',
  },
  dappIcon: {
    height: 56,
    width: 56,
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  dappName: {
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '500',
    lineHeight: 20,
  },
}));

import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';

import { Text } from '@/components/Typography';
import { HeaderBackPressable } from '@/hooks/navigation';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import RcIconAAVE from '@/assets2024/icons/lending/IconAAVE.svg';
import { LendingHistoryHeader } from './Header';
import { SceneAccountHeaderPill } from '@/components/AccountSwitcher/SceneAccountHeaderPill';

const HEADER_HEIGHT = 58;

const LendingHeaderContent = () => {
  const { styles } = useTheme2024({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();

  return (
    <View
      style={[
        styles.headerOuter,
        {
          marginTop: headerTop,
          paddingLeft: 12 + columnInset.left,
          paddingRight: 16 + columnInset.right,
        },
      ]}>
      <View style={styles.headerInner}>
        <View style={styles.headerLeft}>
          <HeaderBackPressable />
          <RcIconAAVE />
          <Text style={styles.title}>Aave</Text>
        </View>

        <View style={styles.headerRight}>
          <SceneAccountHeaderPill
            forScene="Lending"
            variant="compact"
            style={styles.headerAccountSwitcher}
          />
          <LendingHistoryHeader />
        </View>
      </View>
    </View>
  );
};

export function renderLendingHeader() {
  return <LendingHeaderContent />;
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  headerOuter: {
    height: HEADER_HEIGHT,
    paddingHorizontal: 12,
    paddingRight: 16,
    paddingVertical: 10,
  },
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    minWidth: 0,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'flex-end',
    gap: 12,
  },
  headerAccountSwitcher: {
    flexShrink: 1,
    minWidth: 0,
  },
}));

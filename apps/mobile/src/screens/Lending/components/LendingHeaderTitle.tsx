import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';

import { Text } from '@/components/Typography';
import { HeaderBackPressable } from '@/hooks/navigation';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import RcIconAAVE from '@/assets2024/icons/lending/IconAAVE.svg';
import { LendingHistoryHeader } from './Header';
import { HeaderAccountSwitcher } from '@/components/AccountSwitcher/HeaderAccountSwitcher';

const HEADER_HEIGHT = 58;

const LendingHeaderContent = () => {
  const { styles } = useThemeTurbo({ getStyle });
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
          <HeaderAccountSwitcher
            forScene="Lending"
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

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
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
    color: colorsTurbo['neutral-title-1'],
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

import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import RcMemeCoinTitle from '@/assets2024/memecoin/memecoin-title.svg';
import RcIconWarning from '@/assets2024/memecoin/warning.svg';
import { HeaderAccountSwitcher } from '@/components/AccountSwitcher/HeaderAccountSwitcher';
import { HeaderScrollToTopTarget } from '@/components/HeaderScrollToTopTarget';
import { toastWithIcon } from '@/components2024/Toast';
import { ScreenLayouts } from '@/constant/layout';
import { HeaderBackPressable } from '@/hooks/navigation';
import { useThemeTurbo } from '@/hooks/theme';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { createGetStylesTurbo } from '@/utils/styles';

const toastWarning = toastWithIcon(RcIconWarning);

export const MemeCoinHeader = ({
  disableSwitch,
}: {
  disableSwitch?: boolean;
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();
  const warnSwitchUnsupported = () => {
    toastWarning(t('page.memeCoin.addressSwitchUnsupported'));
  };

  return (
    <View style={[styles.outer, { paddingTop: headerTop }]}>
      <View
        style={[
          styles.inner,
          {
            paddingLeft: 12 + columnInset.left,
            paddingRight: 16 + columnInset.right,
          },
        ]}>
        <View style={styles.side}>
          <HeaderBackPressable style={styles.back} />
        </View>
        {/* The page draws its header in JS and keeps `scrollsToTop` off
            (QA 1487), so the middle column carries the deliberate gesture. */}
        <HeaderScrollToTopTarget scene="memecoin.home">
          <RcMemeCoinTitle width={115} height={24} />
        </HeaderScrollToTopTarget>
        <View style={[styles.side, styles.right]}>
          <HeaderAccountSwitcher
            forScene="MakeTransactionAbout"
            disableSwitch={disableSwitch}
            onDisabledPress={warnSwitchUnsupported}
            hideAccountName
            showCaretWhenDisabled
            style={styles.switcher}
          />
        </View>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  outer: {
    backgroundColor: colorsTurbo['neutral-bg-0'],
  },
  inner: {
    // the transparent header overlays the page; screens pad by safeOffHeader
    height: ScreenLayouts.headerAreaHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 16,
  },
  side: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  right: {
    justifyContent: 'flex-end',
  },
  back: {
    marginLeft: 0,
    paddingLeft: 0,
  },
  switcher: {
    flexShrink: 1,
    minWidth: 0,
  },
}));

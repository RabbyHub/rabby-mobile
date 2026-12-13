import React, { useCallback } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import RcMemeCoinTitle from '@/assets2024/memecoin/memecoin-title.svg';
import RcIconWarning from '@/assets2024/memecoin/warning.svg';
import { SceneAccountHeaderPill } from '@/components/AccountSwitcher/SceneAccountHeaderPill';
import { HeaderScrollToTopTarget } from '@/components/HeaderScrollToTopTarget';
import { toastWithIcon } from '@/components2024/Toast';
import { ScreenLayouts } from '@/constant/layout';
import { HeaderBackPressable } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { createGetStyles2024 } from '@/utils/styles';

const toastWarning = toastWithIcon(RcIconWarning);

export const MemeCoinHeader = ({
  disableSwitch,
}: {
  disableSwitch?: boolean;
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();
  const warnSwitchUnsupported = useCallback(() => {
    toastWarning(t('page.memeCoin.addressSwitchUnsupported'));
  }, [t]);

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
          <SceneAccountHeaderPill
            forScene="MakeTransactionAbout"
            variant="compact"
            disableSwitch={disableSwitch}
            onDisabledPress={warnSwitchUnsupported}
            style={styles.switcher}
          />
        </View>
      </View>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  outer: {
    backgroundColor: colors2024['neutral-bg-0'],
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

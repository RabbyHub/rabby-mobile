import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

import { RcIconTabsCC } from '@/assets2024/icons/browser';
import { Text } from '@/components/Typography';
import { browserApis, useDisplayedTabsCount } from '@/hooks/browser/useBrowser';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

const MAX_SHOWN_COUNT = 99;

/** The button's box in the search bar: the 24pt icon and its right padding. */
export const DAPP_DRAWER_TABS_BUTTON_WIDTH = 24 + 12;

// The icon has no left padding, so widen the touch area toward the search text.
const HIT_SLOP = { top: 0, bottom: 0, left: 8, right: 0 };

/**
 * The open-tab count inside the drawer's search bar, the same icon the
 * browser's address bar carries. It opens the tab manager.
 */
export const DappDrawerTabsButton: React.FC = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const count = useDisplayedTabsCount();
  const isOverflow = count > MAX_SHOWN_COUNT;

  const handlePress = useCallback(() => {
    browserApis.setPartialBrowserState({ isShowManage: true });
  }, []);

  return (
    <TouchableOpacity
      style={styles.button}
      hitSlop={HIT_SLOP}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={t('page.browser.BrowserSearchEntry.openWebsites')}
      testID="home-dapp-drawer-tabs-button">
      <View style={styles.icon}>
        <RcIconTabsCC
          width={24}
          height={24}
          color={colorsTurbo['neutral-body']}
        />
        <View style={styles.countContainer} pointerEvents="none">
          <Text style={isOverflow ? styles.countSmall : styles.count}>
            {isOverflow ? `${MAX_SHOWN_COUNT}+` : count}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  button: {
    justifyContent: 'center',
    // 24pt icon + 12pt equals the search side's 12pt + 20pt icon + 4pt gap,
    // which keeps the placeholder centered in the bar.
    paddingRight: 12,
  },
  icon: {
    width: 24,
    height: 24,
  },
  countContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 17,
    fontWeight: '700',
  },
  countSmall: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '700',
  },
}));

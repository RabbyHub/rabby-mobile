import { RcIconCloseCC } from '@/assets/icons/common';
import type { Tab } from '@/core/services/browserService';
import { useThemeTurbo } from '@/hooks/theme';
import { getViewShotUri } from '@/utils/browser';

import { createGetStylesTurbo } from '@/utils/styles';
import { urlUtils } from '@rabby-wallet/base-utils';
import type { StyleProp, ViewStyle } from 'react-native';
import { TouchableOpacity, View } from 'react-native';
import FastImage from 'react-native-fast-image';
import { Text } from '@/components/Typography';

interface Props {
  tab: Tab;
  onPressClose?(tab: Tab): void;
  onPress?(tab: Tab): void;
  isActive?: boolean;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}

export const BrowserTabCard: React.FC<Props> = ({
  tab,
  onPress,
  onPressClose,
  isActive,
  style,
  containerStyle,
}) => {
  const { colorsTurbo, styles } = useThemeTurbo({
    getStyle,
  });

  const urlInfo = urlUtils.canoicalizeDappUrl(tab.url);

  return (
    <View
      style={[
        styles.wrap,
        isActive ? [styles.active, styles.shadow] : null,
        containerStyle,
      ]}>
      <TouchableOpacity
        style={[styles.card, isActive ? null : styles.shadow, style]}
        onPress={() => {
          onPress?.(tab);
        }}>
        <View style={styles.cardHeader}>
          {tab.url ? (
            <TouchableOpacity
              hitSlop={8}
              style={styles.closeIcon}
              onPress={() => onPressClose?.(tab)}>
              <RcIconCloseCC
                width={16}
                height={16}
                color={colorsTurbo['neutral-secondary']}
              />
            </TouchableOpacity>
          ) : null}
          <Text style={styles.cardTitle} numberOfLines={1} ellipsizeMode="tail">
            {urlInfo.fullDomain}
          </Text>
        </View>
        <View style={styles.screenshot}>
          {tab.viewShot ? (
            <FastImage
              source={{ uri: getViewShotUri(tab.viewShot) }}
              style={styles.viewShot}
            />
          ) : null}
        </View>
      </TouchableOpacity>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  card: {
    position: 'relative',
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  shadow: {
    shadowColor: 'rgba(0, 0, 0, 0.02)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 11.9,
    elevation: 2,
  },
  cardHeader: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    position: 'relative',
    textAlign: 'center',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderCurve: 'continuous',
    paddingHorizontal: 30,
    paddingVertical: 6,
    height: 30,
    flex: 0,
  },
  cardTitle: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    textAlign: 'center',
  },
  closeIcon: {
    position: 'absolute',
    top: 9,
    left: 12,
    zIndex: 10,
  },
  screenshot: {
    height: 168,
  },
  viewShot: {
    width: '100%',
    height: '100%',
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderCurve: 'continuous',
  },
  wrap: {
    padding: 2,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 17,
    borderCurve: 'continuous',
  },

  active: {
    borderColor: colorsTurbo['brand-default'],
  },
}));

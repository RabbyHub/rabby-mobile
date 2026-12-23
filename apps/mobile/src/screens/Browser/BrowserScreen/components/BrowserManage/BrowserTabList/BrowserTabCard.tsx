import React, { useEffect, useMemo, useState } from 'react';
import { RcIconCloseCC } from '@/assets/icons/common';
import type { Tab } from '@/core/services/browserService';
import { useTheme2024 } from '@/hooks/theme';
import { getViewShotUri } from '@/utils/browser';

import { createGetStyles2024 } from '@/utils/styles';
import { urlUtils } from '@rabby-wallet/base-utils';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import FastImage from 'react-native-fast-image';
import { Text } from '@/components/Typography';
import { useBrowserTabThumbnailUri } from '@/screens/Browser/BrowserScreen/hooks/useBrowserTabThumbnail';

interface Props {
  tab: Tab;
  onPressClose?(tab: Tab): void;
  onPress?(tab: Tab): void;
  onImageLoadEnd?(tab: Tab, info: { isFallback: boolean }): void;
  isActive?: boolean;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}

export const BrowserTabCard = React.memo(function BrowserTabCard({
  tab,
  onPress,
  onPressClose,
  onImageLoadEnd,
  isActive,
  style,
  containerStyle,
}: Props) {
  const { colors2024, styles } = useTheme2024({
    getStyle,
  });

  const urlInfo = urlUtils.canoicalizeDappUrl(tab.url);
  const originalUri = tab.viewShot ? getViewShotUri(tab.viewShot) : null;
  const thumbnailUri = useBrowserTabThumbnailUri(tab.viewShot);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [loadedUri, setLoadedUri] = useState<string | null>(null);

  useEffect(() => {
    setFailedUri(null);
    setLoadedUri(null);
  }, [tab.viewShot]);

  const hasDistinctThumbnail = !!thumbnailUri && thumbnailUri !== originalUri;
  let displayUri: string | null = null;
  if (thumbnailUri && failedUri !== thumbnailUri) {
    displayUri = thumbnailUri;
  } else if (hasDistinctThumbnail && originalUri && failedUri !== originalUri) {
    displayUri = originalUri;
  }

  const isImageLoaded = !!displayUri && loadedUri === displayUri;
  const showSkeleton =
    !!tab.viewShot && (!thumbnailUri || (!!displayUri && !isImageLoaded));
  const imageSource = useMemo(
    () => (displayUri ? { uri: displayUri } : undefined),
    [displayUri],
  );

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
                color={colors2024['neutral-secondary']}
              />
            </TouchableOpacity>
          ) : null}
          <Text style={styles.cardTitle} numberOfLines={1} ellipsizeMode="tail">
            {urlInfo.fullDomain}
          </Text>
        </View>
        <View style={styles.screenshot}>
          {displayUri && imageSource ? (
            <FastImage
              source={imageSource}
              resizeMode={FastImage.resizeMode.cover}
              style={[styles.viewShot, !isImageLoaded && styles.viewShotHidden]}
              onLoad={() => {
                setLoadedUri(displayUri);
                onImageLoadEnd?.(tab, {
                  isFallback: displayUri === originalUri,
                });
              }}
              onError={() => {
                setFailedUri(displayUri);
                setLoadedUri(null);
              }}
            />
          ) : null}
          {showSkeleton ? (
            <View style={styles.skeletonOverlay} pointerEvents="none">
              <View style={styles.screenshotSkeleton} />
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    </View>
  );
});

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  card: {
    position: 'relative',
    backgroundColor: colors2024['neutral-bg-1'],
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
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
    backgroundColor: colors2024['neutral-bg-2'],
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
    color: colors2024['neutral-title-1'],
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
  skeletonOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  screenshotSkeleton: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    backgroundColor: colors2024['neutral-bg-4'],
  },
  viewShot: {
    width: '100%',
    height: '100%',
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderCurve: 'continuous',
  },
  viewShotHidden: {
    opacity: 0,
  },
  wrap: {
    padding: 2,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 17,
    borderCurve: 'continuous',
  },

  active: {
    borderColor: colors2024['brand-default'],
  },
}));

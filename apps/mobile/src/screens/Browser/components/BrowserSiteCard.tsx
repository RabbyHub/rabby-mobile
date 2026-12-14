import RcIconStarFull from '@/assets/icons/dapp/icon-star-mini-full.svg';
import hotDappList from '@/constant/hot-dapp.json';
import { HighlightText } from '@/components2024/HighlightText';
import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { DappIcon } from '@/screens/Dapps/components/DappIcon';
import { createGetStylesTurbo } from '@/utils/styles';
import { stringUtils } from '@rabby-wallet/base-utils';
import React from 'react';
import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';
import { Image, Platform, TouchableOpacity, View } from 'react-native';
// import { TouchableOpacity } from 'react-native-gesture-handler';
import { Text } from '@/components/Typography';

const hotDappIconMap = new Map(
  hotDappList.map(item => [item.origin, item.logo] as const),
);

export const BrowserSiteListBy = ({
  data,
}: {
  data: NonNullable<DappInfo['info']>['collected_list'];
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  return data?.length ? (
    <View style={styles.listBy}>
      {data.slice(0, 6).map(item => {
        return (
          <Image
            style={styles.listByIcon}
            source={{ uri: item.logo_url }}
            key={item.logo_url}
          />
        );
      })}
    </View>
  ) : null;
};

interface DappCardProps {
  data: DappInfo;
  style?: StyleProp<ViewStyle>;
  onPress?: (dapp: DappInfo) => void;
  onFavoritePress?: (dapp: DappInfo) => void;
  isActive?: boolean;
  isShowDesc?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  isShowListBy?: boolean;
  isShowFavorite?: boolean;
  isShowBorder?: boolean;
  keyword?: string;
  ignorePressMoveThreshold?: number;
}

export const BrowserSiteCard: React.FC<DappCardProps> = ({
  data,
  onPress,
  containerStyle,
  ignorePressMoveThreshold,
  ...rest
}) => {
  // const { styles } = useThemeTurbo({ getStyle });
  const pressStartRef = React.useRef({ x: 0, y: 0 });

  const handlePressIn = React.useCallback((event: GestureResponderEvent) => {
    pressStartRef.current = {
      x: event.nativeEvent.pageX,
      y: event.nativeEvent.pageY,
    };
  }, []);

  const handlePress = React.useCallback(
    (event: GestureResponderEvent) => {
      if (ignorePressMoveThreshold) {
        const diffX = event.nativeEvent.pageX - pressStartRef.current.x;
        const diffY = event.nativeEvent.pageY - pressStartRef.current.y;
        if (Math.hypot(diffX, diffY) > ignorePressMoveThreshold) {
          return;
        }
      }

      onPress?.(data);
    },
    [data, ignorePressMoveThreshold, onPress],
  );

  return (
    <TouchableOpacity
      onPressIn={handlePressIn}
      onPress={handlePress}
      style={containerStyle}>
      <BrowserSiteCardInner data={data} {...rest} />
    </TouchableOpacity>
  );
};

export const BrowserSiteCardInner: React.FC<DappCardProps> = ({
  isActive,
  data,
  keyword,
  style,
  isShowDesc = false,
  isShowListBy = false,
  isShowFavorite = false,
  isShowBorder = false,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const icon = hotDappIconMap.get(data.origin) || data.icon;

  // const chain = findChain({ enum: data.chainId });

  return (
    <View
      style={[
        styles.dappCard,
        isShowBorder ? styles.dappCardBorder : null,
        style,
      ]}>
      <View style={styles.body}>
        <View style={styles.dappIconWraper}>
          <DappIcon
            source={
              icon
                ? {
                    uri: icon,
                  }
                : undefined
            }
            origin={data.origin}
            style={styles.dappIcon}
          />
          {isActive ? <View style={styles.dappIconCircle} /> : null}
          <>
            {/* {data?.isConnected && chain ? (
              chain.isTestnet ? (
                <TestnetChainLogo
                  name={chain.name}
                  style={styles.chainIcon}
                  size={styles.chainIcon.width}
                />
              ) : (
                <Image
                  source={{
                    uri: chain?.logo,
                  }}
                  style={styles.chainIcon}
                />
              )
            ) : null} */}
            {/* {!data?.isConnected ? (
              <RcIconDisconnect style={styles.chainIcon} />
            ) : null} */}
          </>
        </View>
        <View style={styles.dappContent}>
          {data.name ? (
            <>
              {keyword ? (
                <HighlightText
                  style={styles.dappTitle}
                  highlightStyle={styles.dappOriginHighlight}
                  numberOfLines={1}
                  searchWords={[keyword]}
                  textToHighlight={data.name}
                />
              ) : (
                <Text style={[styles.dappTitle]} numberOfLines={1}>
                  {data.name}
                </Text>
              )}
            </>
          ) : null}
          <View style={styles.dappInfo}>
            <Text style={styles.dappOrigin} numberOfLines={1}>
              {stringUtils.unPrefix(data.origin, 'https://')}
            </Text>
            {isShowListBy &&
            data.origin &&
            data.info?.collected_list?.length ? (
              <View style={styles.divider} />
            ) : null}
            {isShowListBy && data.info?.collected_list?.length ? (
              <BrowserSiteListBy data={data.info?.collected_list} />
            ) : null}
          </View>
        </View>

        {/* <TouchableOpacity
          style={styles.dappAction}
          // disallowInterruption={true}
          hitSlop={10}
          onLongPress={noop}
          onPress={() => {
            onFavoritePress?.(data);
          }}>
          {data.isFavorite ? <RcIconStarFull /> : <RcIconStar />}
        </TouchableOpacity> */}
      </View>
      {data.info?.description && !isActive && isShowDesc ? (
        <View style={styles.footer}>
          <View style={styles.dappDesc}>
            <Text style={styles.dappDescText} numberOfLines={1}>
              {data.info.description}
            </Text>
          </View>
        </View>
      ) : null}
      {isShowFavorite && data.isFavorite ? (
        <View style={styles.badge}>
          <RcIconStarFull width={12} height={12} />
        </View>
      ) : null}
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  dappCard: {
    borderRadius: 20,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    // borderWidth: 1,
    // borderColor: colorsTurbo['neutral-line'],
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 24,
    minHeight: 70,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',

    position: 'relative',

    // ...Platform.select({
    //   ios: {
    //     shadowColor: 'rgba(0, 0, 0, 0.02)',
    //     shadowOffset: { width: 0, height: 10 },
    //     shadowOpacity: 1,
    //     shadowRadius: 11.9,
    //   },
    //   android: {
    //     // elevation: 4,
    //   },
    // }),
  },

  dappCardBorder: {
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(0, 0, 0, 0.02)',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 1,
        shadowRadius: 11.9,
      },
      android: {
        // elevation: 4,
      },
    }),
  },

  dappContent: {
    flex: 1,
    flexDirection: 'column',
    gap: 4,
    overflow: 'hidden',
  },
  dappTitle: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-title-1'],
  },
  dappOrigin: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
    minWidth: 0,
    flex: 1,
  },

  dappOriginHighlight: {
    color: colorsTurbo['brand-default'],
  },

  dappInfo: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    overflow: 'hidden',
  },

  dappName: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    flexShrink: 1,
  },

  divider: {
    width: 1,
    height: 12,
    backgroundColor: colorsTurbo['neutral-line'],
  },

  dappAction: {
    padding: 8,
    marginRight: -8,
  },
  body: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  footer: {
    marginTop: 8,
  },
  dappDesc: {
    position: 'relative',
    backgroundColor: colorsTurbo['neutral-bg-2'],
    padding: 8,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  dappDescText: {
    fontSize: 14,
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
  },
  dappIconWraper: {
    position: 'relative',
  },
  dappIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  dappIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 40,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: colorsTurbo['green-default'],
    position: 'absolute',
    top: -4,
    left: -4,
  },
  chainIcon: {
    width: 16,
    height: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    position: 'absolute',
    right: 0,
    bottom: -2.5,
  },
  listBy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  listByIcon: {
    width: 12,
    height: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    opacity: 0.7,
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: colorsTurbo['orange-light-1'],
    paddingVertical: 3,
    paddingHorizontal: 12,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 12,
    borderCurve: 'continuous',
  },
}));

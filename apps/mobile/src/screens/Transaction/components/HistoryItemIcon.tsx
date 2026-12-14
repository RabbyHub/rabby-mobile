import React, { useMemo } from 'react';
import RcIconSend from '@/assets2024/icons/history/IconSend.svg';
import RcIconSendDark from '@/assets2024/icons/history/IconSendDark.svg';
import RcIconSwitch from '@/assets2024/icons/history/IconSwitch.svg';
// import RcIconContract from '@/assets/icons/history/contract.svg';
import RcIconApproval from '@/assets2024/icons/history/IconApprove.svg';
import RcIconApprovalDark from '@/assets2024/icons/history/IconApproveDark.svg';
import RcIconReceive from '@/assets2024/icons/history/IconReceive.svg';
import RcIconReceiveDark from '@/assets2024/icons/history/IconReceiveDark.svg';
import RcIconRevoke from '@/assets2024/icons/history/IconRevoke.svg';
import RcIconRevokeDark from '@/assets2024/icons/history/IconRevokeDark.svg';
import RcIconContract from '@/assets2024/icons/history/IconContract.svg';
import RcIconDefault from '@/assets2024/icons/history/IconDefault.svg';
import RcIconCancel from '@/assets2024/icons/history/IconCancel.svg';
import RcIconCancelDark from '@/assets2024/icons/history/IconCancelDark.svg';
import {
  Image,
  ImageStyle,
  StyleProp,
  StyleSheet,
  ViewStyle,
  View,
} from 'react-native';
import { AssetAvatar } from '@/components';
import { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { Media } from '@/components/Media';
import { IconDefaultNFT } from '@/assets/icons/nft';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { makeHistoryDetailColors } from './detailColors';
import { HistoryItemCateType } from './type';
import { ChainIconFastImage } from '@/components/Chain/ChainIconImage';

interface ItemIconProps {
  type?: HistoryItemCateType | undefined;
  token?: TokenItem | TokenItem[];
  isNft?: boolean;
  style?: StyleProp<ImageStyle>;
  isInDetail?: boolean;
}

export const HistoryItemIcon = ({
  style,
  type,
  token,
  isNft,
  isInDetail,
}: ItemIconProps) => {
  const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });

  // if (iconUri) {
  switch (type) {
    case HistoryItemCateType.GAS_WITHDRAW:
    case HistoryItemCateType.GAS_RECEIVED:
    case HistoryItemCateType.GAS_DEPOSIT:
    case HistoryItemCateType.Send:
    case HistoryItemCateType.Approve:
    case HistoryItemCateType.Revoke:
    case HistoryItemCateType.Recieve:
      const singeToken = token as TokenItem;
      const singleSize = 46;
      return (
        <View style={[styles.imageBox]}>
          {isNft ? (
            <Media
              failedPlaceholder={
                <IconDefaultNFT width={singleSize} height={singleSize} />
              }
              type={singeToken?.content_type || 'image_url'}
              src={singeToken?.content}
              thumbnail={singeToken?.content}
              mediaStyle={isInDetail ? styles.mediaInDetail : styles.media}
              style={isInDetail ? styles.mediaInDetail : styles.media}
              playIconSize={14}
            />
          ) : (
            <AssetAvatar logo={singeToken?.logo_url} size={singleSize} />
          )}
          <ChainIconFastImage
            style={[
              styles.tokenChainIcon,
              isInDetail && styles.tokenChainIconInDetail,
            ]}
            size={20}
            chainServerId={singeToken.chain}
          />
        </View>
      );

    case HistoryItemCateType.Bridge:
    case HistoryItemCateType.Swap:
      const doubleToken = token as TokenItem[];
      return (
        <View style={[styles.imageBox]}>
          <View style={[styles.fromTokenBox]}>
            <AssetAvatar logo={doubleToken?.[0]?.logo_url} size={30} />
          </View>
          <View style={[styles.toTokenBox]}>
            <AssetAvatar
              logo={doubleToken?.[1]?.logo_url}
              size={32}
              logoStyle={styles.swapLogo}
            />
          </View>
          <RcIconSwitch style={[styles.iconTR]} />
        </View>
      );
    case HistoryItemCateType.Contract:
      return <RcIconContract style={[styles.image, style]} />;
    case HistoryItemCateType.Cancel:
      return isLight ? (
        <RcIconCancel style={[styles.image, style]} />
      ) : (
        <RcIconCancelDark style={[styles.image, style]} />
      );
    default:
      return <RcIconDefault style={[styles.image, style]} />;
  }
  // return <RcIconDefault style={[styles.image, style]} />;
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  image: {
    width: 46,
    height: 46,
  },
  swapLogo: {
    borderWidth: 2,
    borderColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  mediaInDetail: {
    width: 46,
    height: 46,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  media: {
    width: 46,
    height: 46,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  fromTokenBox: {
    position: 'absolute',
    left: 2,
    top: 2,
  },
  toTokenBox: {
    position: 'absolute',
    zIndex: 1,
    left: 12,
    top: 12,
  },
  imageBoxInDetail: {
    width: 58,
    height: 58,
  },
  imageBox: {
    width: 46,
    height: 46,
    position: 'relative',
  },
  iconTR: {
    position: 'absolute',
    right: 2,
    top: 2,
  },
  iconBR: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
  },
  tokenChainIcon: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 20,
    height: 20,
    borderWidth: 1,
    borderColor: !isLight
      ? colorsTurbo['neutral-bg-2']
      : colorsTurbo['neutral-bg-1'],
    borderRadius: 1000,
    borderCurve: 'continuous',
  },
  tokenChainIconInDetail: {
    borderColor: makeHistoryDetailColors({ isLight, colorsTurbo }).card,
  },
}));

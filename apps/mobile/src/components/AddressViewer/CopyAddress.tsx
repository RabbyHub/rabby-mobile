import React, { useCallback, useImperativeHandle, useMemo } from 'react';
import type { Ref } from 'react';
import {
  TouchableOpacity,
  View,
  StyleSheet,
  StyleProp,
  TextStyle,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import RNHelpers from '@/core/native/RNHelpers';
import { SvgProps } from 'react-native-svg';

import RcIconCopyCC from '@/assets2024/icons/address/mcopy.svg';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { toast } from '@/components2024/Toast';
import i18next from 'i18next';
import { Text } from '@/components/Typography';

type ContainerOnPressProp = React.ComponentProps<
  typeof TouchableOpacity
>['onPress'] &
  object;
type CopyHandler = (evt?: Parameters<ContainerOnPressProp>[0]) => void;

type Props = {
  address?: string | null;
  sensitive?: boolean;
  style?: SvgProps['style'];
  color?: string;
  onToastSuccess?: (ctx: { address: string }) => void;
  title?: string;
  titleStyle?: StyleProp<TextStyle>;
  icon?:
    | React.ReactNode
    | ((ctx: {
        defaultNode: React.ReactNode;
        iconStyle: SvgProps['style'];
        iconColor: string;
      }) => React.ReactNode);
};
export type CopyAddressIconType = {
  doCopy: CopyHandler;
};
export const CopyAddressIcon = ({
  ref,
  onToastSuccess: propOnToastSucess,
  style,
  // containerStyle,
  address,
  sensitive = false,
  color,
  title,
  titleStyle,
  icon,
}: Props & { ref?: Ref<CopyAddressIconType> }) => {
  const { colors2024, classicalColors: colors } = useTheme2024({
    getStyle: getStyles,
  });

  const onToastSuccess = useCallback<Props['onToastSuccess'] & object>(
    ({ address }) => {
      if (propOnToastSucess) propOnToastSucess({ address });
      else if (sensitive) toast.success(i18next.t('global.copied'));
      else {
        toastCopyAddressSuccess(address);
      }
    },
    [propOnToastSucess, sensitive],
  );

  const handleCopyAddress = useCallback<CopyHandler>(
    async (evt?) => {
      if (!address) return null;

      evt?.stopPropagation();
      if (sensitive) {
        try {
          await RNHelpers.setSensitiveClipboard(address);
        } catch {
          toast.error('Failed to copy');
          return;
        }
      } else {
        Clipboard.setString(address);
      }
      onToastSuccess({ address });
    },
    [address, onToastSuccess, sensitive],
  );

  useImperativeHandle(ref, () => ({
    doCopy: handleCopyAddress,
  }));

  const iconNode = useMemo(() => {
    const iconColor = color || colors2024['neutral-foot'];
    const defaultNode = <RcIconCopyCC color={iconColor} style={style} />;

    if (!icon) return defaultNode;

    if (typeof icon === 'function') {
      return icon({
        defaultNode,
        iconStyle: style,
        iconColor: iconColor,
      });
    }
  }, [icon, color, style, colors2024]);

  return (
    <TouchableOpacity
      style={StyleSheet.flatten([
        style,
        title
          ? {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }
          : {},
      ])}
      onPress={handleCopyAddress}>
      {iconNode}
      {title && <Text style={titleStyle}>{title}</Text>}
    </TouchableOpacity>
  );
};

export function toastCopyAddressSuccess(
  params: string | { hashLikeString?: string; title?: string },
) {
  const address = typeof params === 'string' ? params : params.hashLikeString;
  const title = typeof params === 'string' ? undefined : params.title;

  if (!address) {
    toast.success(title || i18next.t('global.copied'));
    return;
  }

  toast.success(tctx => {
    return (
      <View
        style={{
          flexDirection: 'column',
          justifyContent: 'flex-start',
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {tctx.iconNode}
          <Text style={[tctx.styles.text, tctx.styles.selfDefinedContent]}>
            {title ? title : i18next.t('global.copied')}
          </Text>
        </View>
        <Text style={[tctx.styles.text, tctx.styles.selfDefinedContent]}>
          {address}
        </Text>
      </View>
    );
  });
}

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      container: {},
    };
  },
);

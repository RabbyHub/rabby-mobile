import React, { useCallback, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import {
  useSendNFTFormValuesSelector,
  useSendNFTInternalShallowSelector,
  useInputBlurOnEvents,
} from './hooks/useSendNFT';
import { NFTAmountInput } from './components/AmountInput';
import { Media } from '@/components/Media';
import { IconDefaultNFT } from '@/assets/icons/nft';
import { AddressViewer } from '@/components/AddressViewer';
import { CopyAddressIcon } from '@/components/AddressViewer/CopyAddress';
import ChainIconImage from '@/components/Chain/ChainIconImage';
import { AddressItemShadowView } from '../Address/components/AddressItemShadowView';
import { Text, TextInput } from '@/components/Typography';

export const NFTSection = React.memo(function NFTSection({
  style,
}: RNViewProps) {
  const { styles } = useThemeTurbo({ getStyle: getNFTSectionStyles });
  const { t } = useTranslation();
  const amount = useSendNFTFormValuesSelector(values => values.amount);

  const { chainItem, collectionName, handleFieldChange, nftItem } =
    useSendNFTInternalShallowSelector(ctx => ({
      chainItem: ctx.computed.chainItem,
      collectionName: ctx.computed.collectionName,
      handleFieldChange: ctx.callbacks.handleFieldChange,
      nftItem: ctx.computed.currentNFT,
    }));

  const amountInputRef = useRef<TextInput>(null);
  useInputBlurOnEvents(amountInputRef);
  const handleAmountChange = useCallback(
    (val: number) => {
      handleFieldChange('amount', val + '');
    },
    [handleFieldChange],
  );

  if (!nftItem) {
    return null;
  }

  return (
    <View style={[styles.nftSection, style]}>
      <View style={styles.titleSection}>
        <Text style={styles.sectionTitle}>{t('page.sendNFT.NFT')}</Text>
      </View>
      <AddressItemShadowView>
        <View style={styles.nftContainer}>
          <Text style={styles.nftDetailTitle}>{nftItem.name || '-'}</Text>
          <View style={styles.infoSection}>
            <View style={styles.nftMedia}>
              <Media
                failedPlaceholder={
                  <IconDefaultNFT width={'100%'} height={BASIC_INFO_H} />
                }
                type={nftItem.content_type}
                src={nftItem.content}
                style={styles.images}
                mediaStyle={styles.images}
                playable={true}
                poster={nftItem.content}
              />
            </View>

            {/* right area */}
            <View style={styles.nftDetailBlock}>
              <View style={styles.nftDetailKvs}>
                <View style={[styles.nftDetailLine]}>
                  <Text style={styles.nftDetaiLabel}>
                    {t('page.sendNFT.Collection')}
                  </Text>
                  <Text style={[styles.nftDetailText, styles.nftDetailValue]}>
                    {collectionName || '-'}
                  </Text>
                </View>
                <View style={[styles.nftDetailLine]}>
                  <Text style={styles.nftDetaiLabel}>
                    {t('page.sendNFT.Chain')}
                  </Text>
                  <View style={styles.chainInfo}>
                    <ChainIconImage size={16} chainEnum={chainItem?.enum} />
                    <Text style={[styles.nftDetailValue, styles.chainName]}>
                      {chainItem?.name}
                    </Text>
                  </View>
                </View>
                <View style={[styles.nftDetailLine]}>
                  <Text style={styles.nftDetaiLabel}>
                    {t('page.sendNFT.Contract')}
                  </Text>
                  <View style={[styles.nftDetailValue, styles.nftDetailCopy]}>
                    <AddressViewer
                      address={nftItem.contract_id}
                      showArrow={false}
                      addressStyle={[styles.nftDetailText]}
                    />
                    <CopyAddressIcon address={nftItem.contract_id} />
                  </View>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.amountArea}>
            <Text style={styles.amountLabel}>
              {t('page.sendNFT.SendAmount')}
            </Text>
            <NFTAmountInput
              nftItem={nftItem}
              style={styles.nftAmountInput}
              value={amount}
              onChange={handleAmountChange}
            />
          </View>
        </View>
      </AddressItemShadowView>
    </View>
  );
});

const BASIC_INFO_H = 80;
const getNFTSectionStyles = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    nftSection: {
      width: '100%',
      gap: 12,
    },
    titleSection: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      color: colorsTurbo['neutral-title-1'],
      fontSize: 17,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
    nftContainer: {
      paddingHorizontal: 22,
      paddingVertical: 16,
      width: '100%',
    },
    infoSection: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      fontSize: 14,
      marginTop: 10,
    },
    nftMedia: {
      flexDirection: 'row',
    },
    images: {
      flexShrink: 0,
      height: BASIC_INFO_H,
      width: BASIC_INFO_H,
      borderRadius: 6,
      borderCurve: 'continuous',
      resizeMode: 'cover',
    },
    nftDetailBlock: {
      flexShrink: 1,
      height: BASIC_INFO_H,
      width: '100%',
      marginLeft: 12,
      position: 'relative',
      justifyContent: 'space-between',
    },
    nftDetailTitle: {
      color: colorsTurbo['neutral-title-1'],
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
    },
    nftDetailKvs: {
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
    },
    nftDetailLine: {
      paddingVertical: 4,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    nftDetaiLabel: {
      textAlign: 'left',
      color: colorsTurbo['neutral-secondary'],
      fontSize: 14,
      fontWeight: '500',
      width: 70,
    },
    chainInfo: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
    },
    nftDetailValue: {},
    chainName: {
      marginLeft: 6,
      fontSize: 12,
      color: colorsTurbo['neutral-body'],
      lineHeight: 18,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
    nftDetailText: {
      color: colorsTurbo['neutral-body'],
      fontSize: 12,
      lineHeight: 18,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
    nftDetailCopy: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      fontSize: 14,
      color: colorsTurbo['neutral-foot'],
    },
    amountArea: {
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colorsTurbo['neutral-line'],
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    amountLabel: {
      color: colorsTurbo['neutral-secondary'],
      fontSize: 14,
      fontWeight: '500',
    },
    nftAmountInput: {
      borderColor: colorsTurbo['neutral-bg-2'],
      backgroundColor: colorsTurbo['neutral-bg-2'],
      color: colorsTurbo['neutral-title-1'],
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 4,
      borderCurve: 'continuous',
    },
  };
});

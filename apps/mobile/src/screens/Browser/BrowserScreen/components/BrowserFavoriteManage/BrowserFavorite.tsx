import React, { useMemo, useState } from 'react';
import { Platform, TouchableOpacity, View } from 'react-native';

import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import { BrowserSiteCard } from '@/screens/Browser/components/BrowserSiteCard';
import { useBrowserBookmark } from '@/hooks/browser/useBrowserBookmark';
import RcIconDelete from '@/assets2024/icons/browser/delete.svg';
import { ScrollView } from 'react-native-gesture-handler';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BrowserSiteCardList } from '@/screens/Browser/components/BrowserSiteCardList';
import { Text } from '@/components/Typography';
export function BrowserFavorite({
  onPress,
}: {
  onPress?(dapp: DappInfo): void;
  isInBottomSheet?: boolean;
}) {
  const { styles } = useThemeTurbo({
    getStyle,
  });
  const { bookmarkList, removeBookmark } = useBrowserBookmark();

  const [isEditing, setIsEditing] = React.useState(false);

  const [removedItems, setRemovedItems] = useState<string[]>([]);

  const list = useMemo(() => {
    return bookmarkList.filter(item => !removedItems.includes(item.origin));
  }, [bookmarkList, removedItems]);

  const { t } = useTranslation();

  const startEditing = () => {
    setIsEditing(true);
    setRemovedItems([]);
  };

  const completeEditing = () => {
    setIsEditing(false);
    removedItems.forEach(url => {
      removeBookmark(url);
    });
  };

  const handleRemoveLocal = (url: string) => {
    setRemovedItems(prev => [...prev, url]);
  };

  const handle = () => {
    if (isEditing) {
      completeEditing();
    } else {
      startEditing();
    }
  };

  if (!bookmarkList.length) {
    return null;
  }

  return (
    <View style={styles.container}>
      <BrowserSiteCardList
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>
              {t('page.browser.BrowserSearch.favorite')}
            </Text>
            <TouchableOpacity onPress={handle}>
              <Text style={styles.edit}>
                {isEditing ? t('global.Done') : t('global.Edit')}
              </Text>
            </TouchableOpacity>
          </View>
        }
        isInBottomSheet
        data={list}
        onPress={isEditing ? undefined : onPress}
        style={styles.list}
        isShowDelete={isEditing}
        onDeletePress={dapp => handleRemoveLocal(dapp.origin)}
      />

      {/* <View style={styles.grid}>
        {bookmarkList?.map(item => {
          if (removedItems.includes(item.origin)) {
            return null;
          }
          return (
            <View key={item.origin} style={styles.itemWrapper}>
              {isEditing ? (
                <TouchableOpacity
                  onPress={() => handleRemoveLocal(item.origin)}>
                  <RcIconDelete />
                </TouchableOpacity>
              ) : null}
              <BrowserSiteCard
                data={item}
                onPress={isEditing ? undefined : onPress}
                key={item.origin}
                containerStyle={{ width: '100%' }}
              />
            </View>
          );
        })}
      </View> */}
    </View>
  );
}
const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 20,
  },
  header: {
    paddingHorizontal: 8,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '800',
  },
  edit: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 18,
  },

  grid: {
    gap: 8,
  },

  itemWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
}));

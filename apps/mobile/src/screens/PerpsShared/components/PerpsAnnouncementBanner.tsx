import RcArrowRight from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import RcNoticeWarning from '@/assets2024/icons/perps/PerpsNoticeWarningCC.svg';
import { MarkdownNative } from '@/components/Markdown/MarkdownNative';
import { parseMarkdown } from '@/components/Markdown/parseMarkdown';
import { Text } from '@/components/Typography';
import type { PerpsEvent } from '@/core/apis/perpsEvents';
import {
  dismissPerpsAnnouncement,
  usePerpsAnnouncement,
} from '@/hooks/perps/usePerpsAnnouncement';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { useTheme2024 } from '@/hooks/theme';
import { useIsTipsPopupVisible, useShowTipsPopup } from '@/hooks/useTipsPopup';
import {
  formatPerpsAnnouncementTime,
  formatPerpsAnnouncementTitle,
  getPerpsAnnouncementTone,
  type PerpsAnnouncementTone,
} from '@/utils/perpsAnnouncement';
import { createGetStyles2024 } from '@/utils/styles';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export type PerpsAnnouncementBannerProps = {
  event: PerpsEvent;
  /** Opens a market for `listing` events; called only for known markets. */
  onOpenMarket: (coin: string) => void;
  style?: StyleProp<ViewStyle>;
};

/** One 18pt line inside 12pt padding; the text never wraps or scales. */
export const PERPS_ANNOUNCEMENT_BANNER_HEIGHT = 42;

/**
 * One-line Perps announcement (Figma notice 86989:367467). Tapping a listing
 * dismisses it and opens the market; other types open the detail popup and
 * are dismissed once that popup closes.
 */
export const PerpsAnnouncementBanner: React.FC<PerpsAnnouncementBannerProps> =
  React.memo(({ event, onOpenMarket, style }) => {
    const { colors2024, styles } = useTheme2024({ getStyle });
    const { i18n, t } = useTranslation();
    const showTipsPopup = useShowTipsPopup();
    const tone: PerpsAnnouncementTone =
      getPerpsAnnouncementTone(event.type) ?? 'warning';
    const owner = `perps-announcement:${event.id}`;
    const popupVisible = useIsTipsPopupVisible(owner);
    const popupShownRef = useRef(false);
    const title = useMemo(
      () => formatPerpsAnnouncementTitle(event, i18n.language),
      [event, i18n.language],
    );

    useEffect(() => {
      if (popupVisible) {
        popupShownRef.current = true;
      } else if (popupShownRef.current) {
        popupShownRef.current = false;
        dismissPerpsAnnouncement(event.id);
      }
    }, [event.id, popupVisible]);

    const handlePress = useCallback(() => {
      if (event.type === 'listing') {
        dismissPerpsAnnouncement(event.id);
        const coin = event.symbols.find(
          symbol => !!perpsStore.getState().marketDataMap[symbol],
        );
        if (coin) {
          onOpenMarket(coin);
        }
        return;
      }
      showTipsPopup({
        title: t('page.perps.announcement.title'),
        desc: (
          <PerpsAnnouncementDetail
            event={event}
            language={i18n.language}
            title={event.type_label ? `${event.type_label} ${title}` : title}
          />
        ),
        buttonType: 'hyperliquid',
        buttonTitle: t('page.perps.pro.funding.gotIt'),
        retainContentOnClose: true,
        owner,
      });
    }, [event, i18n.language, onOpenMarket, owner, showTipsPopup, t, title]);

    const toneColor = colors2024[TONE_TEXT[tone]];

    return (
      <Pressable
        accessibilityRole="button"
        onPress={handlePress}
        style={[styles.container, styles[tone], style]}
        testID="perps-announcement-banner">
        <View style={styles.icon}>
          <RcNoticeWarning color={toneColor} height={14} width={14} />
        </View>
        <Text numberOfLines={1} style={[styles.text, { color: toneColor }]}>
          {event.type_label ? (
            <>
              <Text style={styles.label}>{event.type_label}</Text>{' '}
            </>
          ) : null}
          {title}
        </Text>
        <View style={styles.arrow}>
          <RcArrowRight color={toneColor} height={12} width={12} />
        </View>
      </Pressable>
    );
  });

PerpsAnnouncementBanner.displayName = 'PerpsAnnouncementBanner';

/**
 * The current announcement, if any. It subscribes here instead of in the host
 * screen, so loading, changing or dismissing an announcement re-renders only
 * this component.
 */
export const PerpsAnnouncement: React.FC<
  Omit<PerpsAnnouncementBannerProps, 'event'>
> = React.memo(({ onOpenMarket, style }) => {
  const announcement = usePerpsAnnouncement();

  return announcement ? (
    <PerpsAnnouncementBanner
      key={announcement.id}
      event={announcement}
      onOpenMarket={onOpenMarket}
      style={style}
    />
  ) : null;
});

PerpsAnnouncement.displayName = 'PerpsAnnouncement';

const TONE_TEXT = {
  danger: 'red-default',
  success: 'green-default',
  warning: 'orange-default',
} as const;

const PerpsAnnouncementDetail: React.FC<{
  event: PerpsEvent;
  language: string;
  title: string;
}> = ({ event, language, title }) => {
  const { colors2024, styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const contentStyle = useMemo(
    () => ({ maxHeight: Math.max(160, height * 0.4) }),
    [height],
  );
  const markdown = useMemo(
    () =>
      event.type === 'corporate_action' && event.content
        ? parseMarkdown(event.content)
        : null,
    [event.content, event.type],
  );
  const timeRows = [
    { label: t('page.perps.announcement.startTime'), value: event.start_at },
    { label: t('page.perps.announcement.endTime'), value: event.end_at },
  ].filter(row => row.value != null);

  return (
    <View testID="perps-announcement-detail">
      <Text style={styles.detailSubtitle}>{title}</Text>
      {event.content ? (
        markdown?.success ? (
          <MarkdownNative
            markdown={event.content}
            parsedMarkdown={markdown}
            style={contentStyle}
            textColor={colors2024['neutral-title-1']}
            headingColor={colors2024['neutral-title-1']}
            fontFamily="SF Pro Rounded"
          />
        ) : (
          <ScrollView style={contentStyle}>
            <Text style={styles.detailContent}>{event.content}</Text>
          </ScrollView>
        )
      ) : null}
      {timeRows.length ? (
        <View style={styles.detailTable}>
          {timeRows.map(row => (
            <View key={row.label} style={styles.detailRow}>
              <Text style={styles.detailRowLabel}>{row.label}</Text>
              <Text style={styles.detailRowValue}>
                {formatPerpsAnnouncementTime(row.value as number, language)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    alignItems: 'flex-start',
    borderRadius: 8,
    borderCurve: 'continuous',
    flexDirection: 'row',
    gap: 2,
    height: PERPS_ANNOUNCEMENT_BANNER_HEIGHT,
    padding: 12,
  },
  // Figma notice-color-danger-background #FF453A1A (not the red-light-1 token).
  danger: { backgroundColor: 'rgba(255, 69, 58, 0.1)' },
  warning: { backgroundColor: colors2024['orange-light-1'] },
  success: { backgroundColor: colors2024['green-light-1'] },
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    height: 18,
    justifyContent: 'center',
    width: 18,
  },
  text: {
    flex: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    includeFontPadding: false,
    lineHeight: 18,
    minWidth: 0,
  },
  label: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
  arrow: {
    alignItems: 'center',
    flexShrink: 0,
    height: 18,
    justifyContent: 'center',
    width: 12,
  },
  detailSubtitle: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 20,
    marginBottom: 20,
    textAlign: 'center',
  },
  detailContent: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 22,
  },
  detailTable: {
    backgroundColor: colors2024['neutral-bg-2'],
    borderRadius: 12,
    borderCurve: 'continuous',
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  detailRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  detailRowLabel: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
  },
  detailRowValue: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
}));

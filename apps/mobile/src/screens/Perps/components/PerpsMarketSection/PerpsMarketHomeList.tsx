import React from 'react';
import { Platform, View } from 'react-native';
import { useWindowDimensions } from '@/core/dimensions';
import { PERPS_HEADER_HEIGHT } from '../../../PerpsShared/constants';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme2024 } from '@/hooks/theme';
import { ScreenStoreActivityProvider } from '@/hooks/storeActivity/ScreenStoreActivityProvider';
import { usePerpsMarketListInputs } from '../../hooks/usePerpsMarketListInputs';
import { createGetStyles2024 } from '@/utils/styles';
import {
  usePerpsGroupedMarketData,
  type VisibleCategory,
} from '../../hooks/usePerpsGroupedMarketData';
import { PerpsMarketListRow } from './PerpsMarketListRow';
import { PerpsCategorySectionHeader } from './PerpsCategorySectionHeader';

type Props = {
  onItemPress: (market: string) => void;
  footerHeight?: number;
};

type SectionsProps = Props & { categories: VisibleCategory[] };

// The Simple header and account card always precede the markets. The card has
// a 72dp sparkline slot, 30dp vertical padding, 56dp lower strip and borders.
// The caller also excludes the fixed action row outside the scroll view.
// Never assume alerts, positions or promotions are present.
const MIN_ACCOUNT_CARD_HEIGHT = 160;
// Each section has an 18dp icon + 42dp margins. Each row has a 40dp avatar
// and 14dp padding on either side. Keep the last card's radius off screen.
const MIN_CATEGORY_HEADER_HEIGHT = 60;
const MIN_ROW_HEIGHT = 68;
const CARD_EDGE_BUFFER = 16;
const ROW_BATCH_SIZE = 5;

function firstWindowRows(categories: VisibleCategory[], height: number) {
  let remaining =
    height - PERPS_HEADER_HEIGHT - MIN_ACCOUNT_CARD_HEIGHT + CARD_EDGE_BUFFER;
  let rows = 0;
  for (const category of categories) {
    remaining -= MIN_CATEGORY_HEADER_HEIGHT;
    const count = Math.min(
      category.items.length,
      Math.max(1, Math.ceil(remaining / MIN_ROW_HEIGHT)),
    );
    rows += count;
    remaining -= count * MIN_ROW_HEIGHT;
    if (remaining <= 0) {
      break;
    }
  }
  return rows;
}

const MarketSection = React.memo(function MarketSection({
  category,
  rowCount,
  onItemPress,
  cardStyle,
}: Props & {
  category: VisibleCategory;
  rowCount: number;
  cardStyle: React.ComponentProps<typeof View>['style'];
}) {
  return (
    <View>
      <PerpsCategorySectionHeader cfg={category.cfg} />
      <View style={cardStyle}>
        {category.items.slice(0, rowCount).map((item, i) => (
          <PerpsMarketListRow
            key={`${category.id}-${item.name}`}
            name={item.name}
            rank={category.cfg.showRankOnHome ? i + 1 : undefined}
            onSelect={onItemPress}
          />
        ))}
      </View>
    </View>
  );
});

const MarketSections = ({
  categories,
  onItemPress,
  rowLimit = Infinity,
}: SectionsProps & { rowLimit?: number }) => {
  const { styles } = useTheme2024({ getStyle });
  const sections: React.ReactElement[] = [];
  let remaining = rowLimit;
  for (const category of categories) {
    if (remaining <= 0) {
      break;
    }
    const rowCount = Math.min(remaining, category.items.length);
    sections.push(
      <MarketSection
        key={category.id}
        category={category}
        rowCount={rowCount}
        cardStyle={styles.card}
        onItemPress={onItemPress}
      />,
    );
    remaining -= rowCount;
  }
  return <>{sections}</>;
};

const AndroidMarketSections = (props: SectionsProps) => {
  const { height } = useWindowDimensions();
  const { categories } = props;
  const total = categories.reduce((n, cat) => n + cat.items.length, 0);
  const viewport = height - (props.footerHeight ?? 0);
  const required = viewport > 0 ? firstWindowRows(categories, viewport) : total;
  const [count, setCount] = React.useState(required);
  // Grow synchronously on resize. A later keyboard inset or orientation
  // change must never remove mounted rows or clamp the current scroll offset.
  if (required > count) {
    setCount(required);
  }
  const pending = count < total;

  // Favorites are unbounded. Pace native mounts by row count, not by category.
  useFocusEffect(
    React.useCallback(() => {
      if (!pending) {
        return;
      }
      const frame = requestAnimationFrame(() =>
        setCount(count + ROW_BATCH_SIZE),
      );
      return () => cancelAnimationFrame(frame);
    }, [count, pending]),
  );
  return <MarketSections {...props} rowLimit={count} />;
};

const PerpsMarketHomeListComponent: React.FC<Props> = props => {
  const { visibleHome } = usePerpsGroupedMarketData(usePerpsMarketListInputs());
  const Sections =
    Platform.OS === 'android' ? AndroidMarketSections : MarketSections;
  return <Sections categories={visibleHome} {...props} />;
};

export const PerpsMarketHomeList = React.memo(function PerpsMarketHomeList(
  props: Props,
) {
  return (
    <ScreenStoreActivityProvider label="perps-market-home-list">
      <PerpsMarketHomeListComponent {...props} />
    </ScreenStoreActivityProvider>
  );
});

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  card: {
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-5'],
    backgroundColor: isLight
      ? 'rgba(255, 255, 255, 0.9)'
      : colors2024['neutral-bg-2'],
  },
}));

import React, { useCallback, useState } from 'react';
import {
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  Tabs,
  type NativeFocusChangeEvent,
  type PlatformIcon,
  type TabsAccessoryEnvironment,
} from 'react-native-screens';

import { Text } from '@/components/Typography';
import TouchableView from '@/components/Touchable/TouchableView';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import {
  FloatingTabScrollView,
  FloatingTabsHost,
  type FloatingTab,
} from './components/FloatingTabBar';

/**
 * Playground for a floating tab bar.
 *
 * iOS uses the system bar (`UITabBarController`), drawn with Liquid Glass on
 * iOS 26+ as long as the app does not opt out with
 * `UIDesignRequiresCompatibility` in Info.plist. It drives react-native-screens'
 * `Tabs` directly: React Navigation's `createNativeBottomTabNavigator`
 * (bottom-tabs 7.21) targets screens 4.30+ and trips a native "exactly 1
 * focused tab" assertion on the pinned 4.22.
 *
 * Android's system bar is pinned to the bottom edge, so Android draws its own
 * floating bar in JS (see `FloatingTabsHost`).
 */

type TabKey = 'home' | 'markets' | 'perps' | 'search';

type DemoOptions = {
  showLabels: boolean;
  minimizeOnScroll: boolean;
  showAccessory: boolean;
};

type DemoRow = {
  symbol: string;
  name: string;
  price: string;
  change: number;
  color: string;
};

function sfSymbol(name: string): PlatformIcon {
  return { ios: { type: 'sfSymbol', name } };
}

const ICONS = {
  home: sfSymbol('house'),
  homeSelected: sfSymbol('house.fill').ios,
  markets: sfSymbol('chart.line.uptrend.xyaxis'),
  perps: sfSymbol('infinity'),
  search: sfSymbol('magnifyingglass'),
};

const FLOATING_TABS: FloatingTab<TabKey>[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'markets', label: 'Markets', icon: 'markets' },
  { key: 'perps', label: 'Perps', icon: 'perps' },
];

const FLOATING_SEARCH_TAB: FloatingTab<TabKey> = {
  key: 'search',
  label: 'Search',
  icon: 'search',
};

const TOKENS: DemoRow[] = (
  [
    ['BTC', 'Bitcoin', '$91,482.97', -0.67, '#F7931A'],
    ['ETH', 'Ethereum', '$3,147.95', -2.47, '#627EEA'],
    ['BNB', 'BNB Smart Chain', '$852.53', -1.76, '#F3BA2F'],
    ['SOL', 'Solana', '$138.20', 3.12, '#9945FF'],
    ['ARB', 'Arbitrum', '$0.2141', 1.05, '#28A0F0'],
    ['OP', 'Optimism', '$0.3310', -4.2, '#FF0420'],
    ['POL', 'Polygon', '$0.1402', 0.41, '#8247E5'],
    ['AVAX', 'Avalanche', '$13.07', 2.88, '#E84142'],
    ['LINK', 'Chainlink', '$13.86', -0.12, '#2A5ADA'],
    ['UNI', 'Uniswap', '$5.41', 6.3, '#FF007A'],
    ['AAVE', 'Aave', '$186.02', -3.05, '#B6509E'],
    ['USDC', 'USD Coin', '$1.00', 0.01, '#2775CA'],
  ] as const
).map(([symbol, name, price, change, color]) => ({
  symbol,
  name,
  price,
  change,
  color,
}));

const PERPS: DemoRow[] = TOKENS.slice(0, 8).map(token => ({
  ...token,
  name: `${token.symbol}-USD · 20x`,
}));

const TILE_COLORS = [
  '#FF6B6B',
  '#FFB84D',
  '#FFE066',
  '#69DB7C',
  '#38D9A9',
  '#4DABF7',
  '#748FFC',
  '#B197FC',
  '#F783AC',
  '#FF8787',
  '#63E6BE',
  '#74C0FC',
];

export default function DevUINativeTabs(): JSX.Element {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const navigation = useNavigation();
  const [selectedTab, setSelectedTab] = useState<TabKey>('home');
  const [options, setOptions] = useState<DemoOptions>({
    showLabels: false,
    minimizeOnScroll: false,
    showAccessory: false,
  });

  const toggle = useCallback((key: keyof DemoOptions) => {
    setOptions(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const close = useCallback(() => navigation.goBack(), [navigation]);

  const onNativeFocusChange = useCallback(
    (event: NativeSyntheticEvent<NativeFocusChangeEvent>) => {
      setSelectedTab(event.nativeEvent.tabKey as TabKey);
    },
    [],
  );

  const renderAccessory = useCallback(
    (environment: TabsAccessoryEnvironment) => (
      <View style={styles.accessory}>
        <View style={[styles.tokenLogo, styles.accessoryLogo]}>
          <Text style={styles.accessoryLogoText}>B</Text>
        </View>
        <Text style={styles.accessoryTitle} numberOfLines={1}>
          {environment === 'inline' ? 'BTC $91,482' : 'BTC-USD long · +$128.40'}
        </Text>
      </View>
    ),
    [styles],
  );

  const renderScene = useCallback(
    (key: TabKey) => {
      switch (key) {
        case 'home':
          return (
            <DemoHomeTab options={options} onToggle={toggle} onClose={close} />
          );
        case 'markets':
          return <DemoMarketsTab />;
        case 'perps':
          return <DemoPerpsTab />;
        case 'search':
          return <DemoSearchTab />;
      }
    },
    [options, toggle, close],
  );

  if (Platform.OS === 'android') {
    return (
      <FloatingTabsHost
        tabs={FLOATING_TABS}
        searchTab={FLOATING_SEARCH_TAB}
        selectedKey={selectedTab}
        onSelect={setSelectedTab}
        showLabels={options.showLabels}
        minimizeOnScroll={options.minimizeOnScroll}
        accessory={
          options.showAccessory
            ? {
                regular: renderAccessory('regular'),
                inline: renderAccessory('inline'),
              }
            : undefined
        }
        renderScene={renderScene}
      />
    );
  }

  // An undefined title leaves an icon-only item, like the reference design.
  const label = (title: string) => (options.showLabels ? title : undefined);

  return (
    <Tabs.Host
      onNativeFocusChange={onNativeFocusChange}
      tabBarTintColor={colors2024['neutral-title-1']}
      tabBarMinimizeBehavior={
        options.minimizeOnScroll ? 'onScrollDown' : 'never'
      }
      bottomAccessory={options.showAccessory ? renderAccessory : undefined}
      nativeContainerStyle={{ backgroundColor: colors2024['neutral-bg-1'] }}>
      <Tabs.Screen
        tabKey="home"
        isFocused={selectedTab === 'home'}
        title={label('Home')}
        icon={ICONS.home}
        selectedIcon={ICONS.homeSelected}>
        {renderScene('home')}
      </Tabs.Screen>
      <Tabs.Screen
        tabKey="markets"
        isFocused={selectedTab === 'markets'}
        title={label('Markets')}
        icon={ICONS.markets}>
        {renderScene('markets')}
      </Tabs.Screen>
      <Tabs.Screen
        tabKey="perps"
        isFocused={selectedTab === 'perps'}
        title={label('Perps')}
        icon={ICONS.perps}>
        {renderScene('perps')}
      </Tabs.Screen>
      <Tabs.Screen
        tabKey="search"
        isFocused={selectedTab === 'search'}
        systemItem="search"
        icon={ICONS.search}>
        {renderScene('search')}
      </Tabs.Screen>
    </Tabs.Host>
  );
}

/**
 * The ScrollView must be the first view of each tab so the navigator can
 * switch it to `contentInsetAdjustmentBehavior="automatic"`: the content then
 * scrolls under the translucent bar but can still scroll clear of it.
 */
function DemoTabScroll({ children }: { children: React.ReactNode }) {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const insets = useSafeAreaInsets();

  if (Platform.OS === 'android') {
    return (
      <FloatingTabScrollView
        style={styles.tabScreen}
        contentContainerStyle={[
          styles.tabContent,
          { paddingTop: insets.top + 12 },
        ]}>
        {children}
      </FloatingTabScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.tabScreen}
      contentContainerStyle={styles.tabContent}>
      {children}
    </ScrollView>
  );
}

function DemoHomeTab({
  options,
  onToggle,
  onClose,
}: {
  options: DemoOptions;
  onToggle: (key: keyof DemoOptions) => void;
  onClose: () => void;
}) {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <DemoTabScroll>
      <View style={styles.topBar}>
        <TouchableView style={styles.closeButton} onPress={onClose}>
          <Text style={styles.closeButtonText}>Close</Text>
        </TouchableView>
      </View>
      <Text style={styles.heroTitle}>
        {Platform.OS === 'ios' ? 'Native tabs' : 'Floating tabs'}
      </Text>
      <Text style={styles.heroDesc}>
        {Platform.OS === 'ios'
          ? `UITabBarController · iOS ${String(Platform.Version)}`
          : 'Drawn in JS · solid surface, no live blur'}
      </Text>

      <View style={styles.card}>
        <OptionRow
          label="Show labels"
          value={options.showLabels}
          onToggle={() => onToggle('showLabels')}
        />
        <OptionRow
          label="Minimize on scroll down"
          value={options.minimizeOnScroll}
          onToggle={() => onToggle('minimizeOnScroll')}
        />
        <OptionRow
          label="Bottom accessory"
          value={options.showAccessory}
          onToggle={() => onToggle('showAccessory')}
          last
        />
      </View>

      <Text style={styles.sectionTitle}>Tokens</Text>
      {TOKENS.map(token => (
        <TokenRow key={token.symbol} row={token} />
      ))}
    </DemoTabScroll>
  );
}

function DemoMarketsTab() {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <DemoTabScroll>
      <Text style={styles.heroTitle}>Markets</Text>
      <Text style={styles.heroDesc}>
        {Platform.OS === 'ios'
          ? 'Colorful content shows the glass refraction best.'
          : 'Colorful content shows the fade under the bar.'}
      </Text>
      <View style={styles.tileGrid}>
        {TILE_COLORS.concat(TILE_COLORS).map((color, index) => (
          <View
            key={`${color}-${index}`}
            style={[styles.tile, { backgroundColor: color }]}>
            <Text style={styles.tileText}>
              {TOKENS[index % TOKENS.length].symbol}
            </Text>
          </View>
        ))}
      </View>
    </DemoTabScroll>
  );
}

function DemoPerpsTab() {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <DemoTabScroll>
      <Text style={styles.heroTitle}>Perps</Text>
      {PERPS.concat(PERPS).map((row, index) => (
        <TokenRow key={`${row.symbol}-${index}`} row={row} />
      ))}
    </DemoTabScroll>
  );
}

function DemoSearchTab() {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <DemoTabScroll>
      <Text style={styles.heroTitle}>Search</Text>
      <View style={styles.searchField}>
        <Text style={styles.searchPlaceholder}>Token, dapp or address</Text>
      </View>
      <Text style={styles.sectionTitle}>Trending</Text>
      {TOKENS.slice(3, 9).map(token => (
        <TokenRow key={token.symbol} row={token} />
      ))}
    </DemoTabScroll>
  );
}

function OptionRow({
  label,
  value,
  onToggle,
  last,
}: {
  label: string;
  value: boolean;
  onToggle: () => void;
  last?: boolean;
}) {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <View style={[styles.optionRow, !last && styles.optionRowDivider]}>
      <Text style={styles.optionLabel}>{label}</Text>
      <Switch value={value} onValueChange={onToggle} />
    </View>
  );
}

function TokenRow({ row }: { row: DemoRow }) {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });

  return (
    <View style={styles.tokenRow}>
      <View style={[styles.tokenLogo, { backgroundColor: row.color }]}>
        <Text style={styles.tokenLogoText}>{row.symbol.slice(0, 1)}</Text>
      </View>
      <Text style={styles.tokenName} numberOfLines={1}>
        {row.name}
      </Text>
      <View style={styles.tokenPriceColumn}>
        <Text style={styles.tokenPrice}>{row.price}</Text>
        <Text
          style={[
            styles.tokenChange,
            {
              color:
                row.change >= 0
                  ? colors2024['green-default']
                  : colors2024['red-default'],
            },
          ]}>
          {`${row.change >= 0 ? '+' : ''}${row.change.toFixed(2)}%`}
        </Text>
      </View>
    </View>
  );
}

const getStyles = createGetStyles2024(({ colors2024 }) =>
  StyleSheet.create({
    tabScreen: {
      flex: 1,
      backgroundColor: colors2024['neutral-bg-1'],
    },
    tabContent: {
      paddingHorizontal: 20,
      paddingBottom: 24,
    },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'flex-start',
      marginBottom: 12,
    },
    closeButton: {
      paddingHorizontal: 16,
      height: 36,
      borderRadius: 18,
      borderCurve: 'continuous',
      justifyContent: 'center',
      backgroundColor: colors2024['neutral-bg-2'],
    },
    closeButtonText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors2024['neutral-title-1'],
    },
    heroTitle: {
      fontSize: 32,
      fontWeight: '800',
      color: colors2024['neutral-title-1'],
    },
    heroDesc: {
      marginTop: 6,
      marginBottom: 20,
      fontSize: 14,
      color: colors2024['neutral-secondary'],
    },
    card: {
      borderRadius: 20,
      borderCurve: 'continuous',
      paddingHorizontal: 16,
      backgroundColor: colors2024['neutral-bg-2'],
    },
    optionRow: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    optionRowDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors2024['neutral-line'],
    },
    optionLabel: {
      flex: 1,
      fontSize: 15,
      color: colors2024['neutral-title-1'],
    },
    sectionTitle: {
      marginTop: 28,
      marginBottom: 8,
      fontSize: 20,
      fontWeight: '700',
      color: colors2024['neutral-title-1'],
    },
    tokenRow: {
      height: 72,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    tokenLogo: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tokenLogoText: {
      fontSize: 18,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    tokenName: {
      flex: 1,
      fontSize: 17,
      fontWeight: '600',
      color: colors2024['neutral-title-1'],
    },
    tokenPriceColumn: {
      alignItems: 'flex-end',
    },
    tokenPrice: {
      fontSize: 17,
      fontWeight: '600',
      color: colors2024['neutral-title-1'],
    },
    tokenChange: {
      marginTop: 2,
      fontSize: 14,
    },
    tileGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    tile: {
      width: '47%',
      height: 120,
      borderRadius: 24,
      borderCurve: 'continuous',
      padding: 16,
      justifyContent: 'flex-end',
    },
    tileText: {
      fontSize: 22,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    searchField: {
      height: 48,
      borderRadius: 24,
      borderCurve: 'continuous',
      paddingHorizontal: 18,
      justifyContent: 'center',
      backgroundColor: colors2024['neutral-bg-2'],
    },
    searchPlaceholder: {
      fontSize: 16,
      color: colors2024['neutral-secondary'],
    },
    accessory: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
    },
    accessoryLogo: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: '#F7931A',
    },
    accessoryLogoText: {
      fontSize: 14,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    accessoryTitle: {
      flex: 1,
      fontSize: 15,
      fontWeight: '600',
      color: colors2024['neutral-title-1'],
    },
  }),
);

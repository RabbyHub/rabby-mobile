import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
} from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { StockText } from '@/screens/Stocks/visual';
import { useTheme2024 } from '@/hooks/theme';
import type { StockHoursProps } from './contracts';
import { stockHoursPreference } from './preference.regression';
import { catalogue, type Scenario } from './catalogue.regression';
import { replay } from './calendar.regression';
import {
  offsetMinutes,
  weekMidnights,
  zones,
  type Zone,
} from './time.regression';

type Selection = {
  scenario: Scenario;
  point: number;
  delta: -1 | 0 | 1;
  zone: Zone;
  recovered: boolean;
};
function Action({
  label,
  onPress,
  selected = false,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
}) {
  const { colors2024: c } = useTheme2024();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        paddingHorizontal: 8,
        paddingVertical: 6,
        backgroundColor: c[selected ? 'brand-light-1' : 'neutral-bg-2'],
        borderRadius: 6,
      }}>
      <StockText
        size={13}
        height={16}
        color={c[selected ? 'brand-default' : 'neutral-body']}>
        {label}
      </StockText>
    </Pressable>
  );
}
function Controls({
  selection,
  choose,
  insideSheet,
}: {
  selection: Selection | null;
  choose: (value: Selection | null) => void;
  insideSheet: boolean;
}) {
  const [expanded, expand] = useState(false);
  const [picking, pick] = useState(false);
  const point = selection?.scenario.points[selection.point];
  const now = selection && point ? point.time + selection.delta : 0;
  const label = selection?.scenario.name ?? '真实行情';
  const group = { flexDirection: 'row', flexWrap: 'wrap', gap: 4 } as const;
  const panel = (
    <>
      {selection && point && (
        <>
          <StockText>
            {new Intl.DateTimeFormat('en-GB', {
              timeZone: selection.zone,
              weekday: 'short',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            }).format(now * 1000)}{' '}
            · {selection.zone}
          </StockText>
          <StockText>
            {new Date(now * 1000).toISOString().replace('.000Z', 'Z')} · {now}
          </StockText>
          <StockText>
            预期 ·{' '}
            {selection.recovered
              ? '已重试，显示完整周历。'
              : selection.delta < 0
              ? point.before
              : point.expected}
          </StockText>
          <StockText size={12}>{selection.scenario.source}</StockText>
          <View style={group}>
            {selection.scenario.points.map((item, index) => (
              <Action
                key={item.time}
                label={item.label}
                selected={selection.point === index}
                onPress={() =>
                  choose({
                    ...selection,
                    point: index,
                    delta: 0,
                    recovered: false,
                  })
                }
              />
            ))}
          </View>
          {point.before && (
            <View style={group}>
              {([-1, 0, 1] as const).map(delta => (
                <Action
                  key={delta}
                  label={['前一秒', '边界时刻', '后一秒'][delta + 1]!}
                  selected={selection.delta === delta}
                  onPress={() => choose({ ...selection, delta })}
                />
              ))}
            </View>
          )}
          <View style={group}>
            {zones.map(zone => (
              <Action
                key={zone}
                label={zone}
                selected={zone === selection.zone}
                onPress={() => choose({ ...selection, zone })}
              />
            ))}
          </View>
        </>
      )}
      {(!selection || picking) &&
        [false, true].map(abnormal => (
          <View key={String(abnormal)} style={{ gap: 4 }}>
            <StockText weight="bold">
              {abnormal ? '异常输入' : '正常交易日历'}
            </StockText>
            <View style={group}>
              {catalogue
                .filter(s => !!s.abnormal === abnormal)
                .map(s => (
                  <Action
                    key={s.name}
                    label={s.name}
                    selected={selection?.scenario === s}
                    onPress={() => {
                      choose({
                        scenario: s,
                        point: 0,
                        delta: 0,
                        zone: s.zone,
                        recovered: false,
                      });
                      pick(false);
                    }}
                  />
                ))}
            </View>
          </View>
        ))}
    </>
  );
  return (
    <View style={{ paddingHorizontal: 12, paddingVertical: 4, gap: 4 }}>
      <View style={group}>
        <Action
          label={'交易时间场景 · ' + label}
          onPress={() => expand(!expanded)}
        />
        {selection && (
          <>
            <Action
              label="换场景"
              onPress={() => {
                expand(true);
                pick(true);
              }}
            />
            <Action
              label="恢复真实行情"
              onPress={() => {
                choose(null);
                expand(false);
                pick(false);
              }}
            />
          </>
        )}
      </View>
      {expanded &&
        (insideSheet ? (
          panel
        ) : (
          <ScrollView
            style={{ maxHeight: 230 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 4 }}>
            {panel}
          </ScrollView>
        ))}
    </View>
  );
}

export function withStockHours(Screen: ComponentType<StockHoursProps>) {
  function StockHoursScreen() {
    const enabled = stockHoursPreference(state => state.enabled);
    const focused = useIsFocused();
    const [selection, choose] = useState<Selection | null>(null);
    const selected = enabled && focused ? selection : null;
    useEffect(() => {
      if (!enabled || !focused) choose(null);
    }, [enabled, focused]);
    const recover = useCallback(
      () => choose(current => current && { ...current, recovered: true }),
      [],
    );
    const observation = useMemo(() => {
      if (!selected) return undefined;
      const { scenario, point, delta, zone, recovered } = selected;
      const now = scenario.points[point]!.time + delta;
      return {
        ...replay(now, scenario.variant, recovered),
        retry: recover,
        zone,
        midnights: weekMidnights(now, zone),
        offsetMinutesAt: (seconds: number) => offsetMinutes(seconds, zone),
      };
    }, [selected, recover]);
    return (
      <Screen
        observation={observation}
        controls={
          enabled &&
          focused && (
            <Controls
              selection={selected}
              choose={choose}
              insideSheet={false}
            />
          )
        }
        sheetControls={
          selected && (
            <Controls selection={selected} choose={choose} insideSheet />
          )
        }
      />
    );
  }
  return StockHoursScreen;
}

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { StockText } from '@/screens/Stocks/visual';
import { useThemeTurbo } from '@/hooks/theme';
import type { StockHoursProps } from './contracts';
import { stockHoursPreference } from './preference.regression';
import {
  catalogue,
  groups,
  sourceFor,
  type Scenario,
} from './scenarios.regression';
import { replay } from './calendar.regression';
import {
  exchange,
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
const zoneNames = {
  'America/New_York': '纽约',
  'Asia/Shanghai': '上海',
  'Asia/Kathmandu': '加德满都',
  'Australia/Sydney': '悉尼',
};
const sessions = {
  overnight: '夜盘',
  pre: '盘前',
  regular: '盘中',
  post: '盘后',
  closed: '休市',
};
const notices = {
  circuit_breaker: '熔断',
  holiday: '假期',
  early_close: '提前收盘',
  other: '其他事件',
  dst: '夏令时',
};
const styles = StyleSheet.create({
  panel: { gap: 6, paddingHorizontal: 16, paddingVertical: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 6 },
});
function Action({
  label,
  onPress,
  selected = false,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
}) {
  const { colorsTurbo: c } = useThemeTurbo();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.action,
        { backgroundColor: c[selected ? 'brand-light-1' : 'neutral-bg-2'] },
      ]}>
      <StockText
        size={13}
        height={16}
        color={c[selected ? 'brand-default' : 'neutral-body']}>
        {label}
      </StockText>
    </Pressable>
  );
}

function Picker({ onPick }: { onPick: (s: Scenario) => void }) {
  const [group, setGroup] = useState<Scenario['group']>('通知何时出现或消失');
  return (
    <>
      <View style={styles.row}>
        {groups.map(item => (
          <Action
            key={item}
            label={item}
            selected={item === group}
            onPress={() => setGroup(item)}
          />
        ))}
      </View>
      {catalogue
        .filter(s => s.group === group)
        .map(s => (
          <Action key={s.name} label={s.name} onPress={() => onPick(s)} />
        ))}
    </>
  );
}
const clocks = new Map<Zone, Intl.DateTimeFormat>();
function clock(now: number, zone: Zone) {
  let format = clocks.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZoneName: 'short',
    });
    clocks.set(zone, format);
  }
  return format.format(now * 1000);
}

function Controls({
  selection,
  choose,
  frame,
  restore,
}: {
  selection: Selection | null;
  choose: (s: Selection | null) => void;
  frame?: ReturnType<typeof replay>;
  restore: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [details, setDetails] = useState(false);
  const [raw, setRaw] = useState(false);
  function select(scenario: Scenario) {
    const boundary = scenario.points.findIndex(
      p => p.label === scenario.startBefore,
    );
    choose({
      scenario,
      point: Math.max(0, boundary),
      delta: boundary < 0 ? 0 : -1,
      zone: scenario.zone ?? exchange,
      recovered: false,
    });
    setPicking(false);
    setDetails(false);
    setRaw(false);
  }
  function live() {
    choose(null);
    restore();
  }
  if (!selection || picking) {
    return (
      <View style={styles.panel}>
        <StockText weight="bold">选择验证目标</StockText>
        <Picker onPick={select} />
        <View style={styles.row}>
          {selection && (
            <Action label="返回当前场景" onPress={() => setPicking(false)} />
          )}
          <Action label="恢复线上" onPress={live} />
        </View>
      </View>
    );
  }
  const { scenario, point, delta, zone, recovered } = selection;
  const step = scenario.points[point]!;
  const now = step.time + delta;
  const expected = delta < 0 ? step.before! : step.expected;
  function go(index: number, seconds: Selection['delta']) {
    choose({ ...selection!, point: index, delta: seconds, recovered: false });
  }
  const previous = point > 0 || (step.before && delta >= 0);
  const next = point + 1 < scenario.points.length || delta < 0;
  return (
    <View style={styles.panel}>
      <StockText weight="bold">{scenario.name}</StockText>
      <StockText>
        {recovered ? '重试后' : step.label}
        {delta < 0 ? ' · 前一秒' : delta > 0 ? ' · 后一秒' : ''}
      </StockText>
      <StockText>
        美东 {clock(now, exchange)}
        {zone !== exchange && '\n' + zoneNames[zone] + ' ' + clock(now, zone)}
      </StockText>
      {!frame?.error && (
        <StockText>
          预期{sessions[expected.session]} ·{' '}
          {expected.notices.length
            ? expected.notices.map(n => notices[n]).join('、')
            : '无通知'}
        </StockText>
      )}
      {scenario.hint && (
        <StockText size={12}>
          {recovered ? '已重试，完整周历可见。' : scenario.hint}
        </StockText>
      )}
      <View style={styles.row}>
        {previous ? (
          <Action
            label="上一步"
            onPress={() => {
              if (step.before && delta >= 0) {
                go(point, delta === 1 ? 0 : -1);
              } else {
                go(point - 1, 0);
              }
            }}
          />
        ) : null}
        {next && (
          <Action
            label="下一步"
            onPress={() => {
              if (delta < 0) {
                go(point, 0);
              } else {
                go(point + 1, scenario.points[point + 1]!.before ? -1 : 0);
              }
            }}
          />
        )}
        <Action label="换场景" onPress={() => setPicking(true)} />
        <Action label="恢复线上" onPress={live} />
        <Action
          label="时区与数据"
          selected={details}
          onPress={() => setDetails(!details)}
        />
      </View>
      {details && (
        <>
          <View style={styles.row}>
            {zones.map(item => (
              <Action
                key={item}
                label={zoneNames[item]}
                selected={zone === item}
                onPress={() => choose({ ...selection, zone: item })}
              />
            ))}
          </View>
          <View style={styles.row}>
            {scenario.points.map((p, i) => (
              <Action
                key={p.label}
                label={p.label}
                selected={point === i}
                onPress={() => go(i, 0)}
              />
            ))}
          </View>
          {step.before && (
            <View style={styles.row}>
              {([-1, 0, 1] as const).map(value => (
                <Action
                  key={value}
                  label={['前一秒', '当秒', '后一秒'][value + 1]!}
                  selected={delta === value}
                  onPress={() => go(point, value)}
                />
              ))}
            </View>
          )}
          <StockText size={12}>
            {sourceFor(scenario, step, recovered)}
          </StockText>
          <StockText size={12}>
            UTC {new Date(now * 1000).toISOString()} · {now}
          </StockText>
          <Action
            label={raw ? '收起接口字段' : '查看接口字段'}
            onPress={() => setRaw(!raw)}
          />
          {raw && frame && (
            <StockText size={12}>
              {JSON.stringify(
                {
                  market: frame.market,
                  sessions: frame.data && {
                    server_time: frame.data.server_time,
                    current: frame.data.current,
                    notices: frame.data.notices,
                    range_start_at: frame.data.range_start_at,
                    range_end_at: frame.data.range_end_at,
                    special_days: frame.data.special_days,
                  },
                },
                null,
                2,
              )}
            </StockText>
          )}
        </>
      )}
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
      if (!enabled || !focused) {
        choose(null);
      }
    }, [enabled, focused]);
    const recover = useCallback(
      () => choose(s => s && { ...s, recovered: true }),
      [],
    );
    const step = selected?.scenario.points[selected.point];
    const now = step && selected ? step.time + selected.delta : undefined;
    const variant = selected?.scenario.variant ?? 'calendar';
    const frame = useMemo(
      () =>
        now === undefined
          ? undefined
          : replay(now, variant, selected?.recovered, step?.feed),
      [now, variant, selected?.recovered, step?.feed],
    );
    const zone = selected?.zone;
    const observation = useMemo(() => {
      if (!frame || now === undefined || !zone) {
        return undefined;
      }
      return {
        ...frame,
        now,
        retry: recover,
        zone,
        midnights: weekMidnights(now, zone),
        offsetMinutesAt: (seconds: number) => offsetMinutes(seconds, zone),
      };
    }, [frame, now, zone, recover]);
    if (!enabled || !focused) {
      return <Screen />;
    }
    return (
      <Screen
        observation={observation}
        controls={open => (
          <View style={styles.panel}>
            <View style={styles.row}>
              <Action label="交易时段回放" onPress={open} />
              {selected && (
                <StockText size={12}>
                  仅回放交易时段，报价使用线上数据
                </StockText>
              )}
            </View>
          </View>
        )}
        sheetControls={restore => (
          <Controls
            selection={selected}
            choose={choose}
            frame={frame}
            restore={restore}
          />
        )}
      />
    );
  }
  return StockHoursScreen;
}

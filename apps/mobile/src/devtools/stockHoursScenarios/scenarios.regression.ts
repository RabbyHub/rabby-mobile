import type { Notice, Session } from '@/screens/Stocks/types';
import type { Feed, Variant } from './calendar.regression';
import { sundaySessions, thursdaySessions } from './captures.regression';
import type { Zone } from './time.regression';

export const groups = [
  '现在是什么时段',
  '通知何时出现或消失',
  '换时区后怎么显示',
  '接口异常后怎么恢复',
] as const;
export type Expected = { session: Session; notices: Notice['type'][] };
export type Point = {
  label: string;
  time: number;
  expected: Expected;
  before?: Expected;
  feed?: Feed;
};
export type Scenario = {
  name: string;
  group: (typeof groups)[number];
  variant?: Variant;
  zone?: Zone;
  points: Point[];
  // Start one second before the named decision so a single Next crosses it.
  startBefore?: string;
  hint?: string;
};
const [hours, notices, zones, responses] = groups;
const expect = (session: Session, ...types: Notice['type'][]): Expected => ({
  session,
  notices: types,
});
const night = expect('overnight'),
  pre = expect('pre'),
  regular = expect('regular'),
  post = expect('post'),
  closed = expect('closed');
const holidayNight = expect('overnight', 'holiday'),
  holidayClosed = expect('closed', 'holiday');
const both = expect('overnight', 'early_close', 'holiday');
const earlyPre = expect('pre', 'early_close'),
  earlyNight = expect('overnight', 'early_close'),
  earlyRegular = expect('regular', 'early_close');
const earlyPost = expect('post', 'early_close'),
  earlyClosed = expect('closed', 'early_close');
const halted = expect('closed', 'circuit_breaker'),
  maintenance = expect('closed', 'other');

// Absolute UTC instants, independent of the civil-time functions generating the fixtures.
function point(
  label: string,
  utc: string | number,
  expected: Expected,
  before?: Expected,
  feed?: Feed,
): Point {
  return {
    label,
    time:
      typeof utc === 'string' ? Date.parse('2026-' + utc + 'Z') / 1000 : utc,
    expected,
    before,
    feed,
  };
}
export const catalogue: Scenario[] = [
  {
    group: notices,
    name: '感恩节通知何时消失',
    startBefore: '周五盘前',
    points: [
      point('提前一天预告', '11-25T05:00', holidayNight, night),
      point(
        '进入假期',
        '11-26T01:00',
        holidayClosed,
        expect('post', 'holiday'),
      ),
      point('假期当晚恢复夜盘', '11-27T01:00', holidayNight, holidayClosed),
      point('提前收盘预告加入', '11-27T05:00', both, holidayNight),
      point('周五盘前', '11-27T09:00', earlyPre, both),
      point('常规开盘', '11-27T14:30', earlyRegular, earlyPre),
    ],
  },
  {
    group: notices,
    name: '提前收盘通知能否跨过周末',
    startBefore: '周一盘前',
    points: [
      point('提前收盘', '11-27T18:00', earlyPost, earlyRegular),
      point('盘后结束', '11-27T22:00', earlyClosed, earlyPost),
      point(
        '周日夜盘',
        sundaySessions.server_time,
        earlyNight,
        undefined,
        'sunday',
      ),
      point('周一盘前', '11-30T09:00', pre, earlyNight),
      point('周一常规开盘', '11-30T14:30', regular, pre),
    ],
  },
  {
    group: notices,
    name: '周五假期连周末何时撤下通知',
    zone: 'Australia/Sydney',
    startBefore: '周一盘前',
    points: [
      point('Good Friday 休市', '04-03T16:00', holidayClosed),
      point('周六仍休市', '04-04T12:00', holidayClosed),
      point('周日夜盘', '04-06T00:00', holidayNight, holidayClosed),
      point('周一盘前', '04-06T08:00', pre, holidayNight),
      point('周一常规开盘', '04-06T13:30', regular, pre),
    ],
  },
  {
    group: notices,
    name: '熔断恢复时通知是否消失',
    variant: 'halt',
    startBefore: '10:15 恢复交易',
    hint: '10:00–10:15 ET 熔断，事件行 notice_until 为 10:30 ET。周历保留 15 分钟缺口。',
    points: [
      point('10:00 触发熔断', '11-17T15:00', halted, regular),
      point('10:15 恢复交易', '11-17T15:15', regular, halted),
      point('原通知截止', '11-17T15:30', regular),
    ],
  },
  {
    group: notices,
    name: '通知先到期时市场是否仍暂停',
    variant: 'custom',
    startBefore: '10:10 通知到期',
    hint: '10:00–10:15 ET 维护，事件行 notice_until 为 10:10 ET。周历保留 15 分钟缺口。',
    points: [
      point('10:00 暂停', '11-18T15:00', maintenance, regular),
      point('10:10 通知到期', '11-18T15:10', closed, maintenance),
      point('10:15 恢复交易', '11-18T15:15', regular, closed),
    ],
  },
  {
    group: hours,
    name: '交易日四个时段如何切换',
    points: [
      point('夜盘转盘前', '11-17T09:00', pre, night),
      point('距开盘 90 分钟', '11-17T13:00', pre),
      point('距开盘 60 分钟', '11-17T13:30', pre),
      point('距开盘 59 分钟', '11-17T13:31', pre),
      point('常规开盘', '11-17T14:30', regular, pre),
      point('常规收盘', '11-17T21:00', post, regular),
      point('转入夜盘', '11-18T01:00', night, post),
    ],
  },
  {
    group: hours,
    name: '周五收盘后何时恢复交易',
    points: [
      point('周五收盘', '11-20T21:00', post, regular),
      point('周五盘后结束', '11-21T01:00', closed, post),
      point('上海进入新的一周', '11-22T16:00', closed, closed),
      point('周日夜盘', '11-23T01:00', night, closed),
      point('周一常规开盘', '11-23T14:30', regular, pre),
    ],
  },
  {
    group: hours,
    name: '周历有历史事件时是否还有通知',
    points: [
      point(
        '12/03 生产盘前',
        thursdaySessions.server_time,
        pre,
        undefined,
        'thursday',
      ),
    ],
    hint: '15 天周历包含感恩节和提前收盘，两份响应的通知均为空。',
  },
  {
    group: zones,
    name: '提前收盘日期何时变为 Today',
    zone: 'Asia/Shanghai',
    startBefore: '上海午夜',
    points: [
      point('上海周五 23:00', '11-27T15:00', earlyRegular),
      point('上海午夜', '11-27T16:00', earlyRegular, earlyRegular),
    ],
  },
  {
    group: zones,
    name: '春季跳时如何显示',
    points: [
      point('切换前 48 小时', '03-06T07:00', expect('overnight', 'dst'), night),
      point(
        '纽约跳过 02 点',
        '03-08T07:00',
        expect('closed', 'dst'),
        expect('closed', 'dst'),
      ),
      point('首次常规开盘', '03-09T13:30', regular, expect('pre', 'dst')),
    ],
  },
  {
    group: zones,
    name: '秋季回拨如何显示',
    points: [
      point('切换前 48 小时', '10-30T06:00', expect('overnight', 'dst'), night),
      point('第一次 01:00', '11-01T05:00', expect('closed', 'dst')),
      point(
        '第二次 01:00',
        '11-01T06:00',
        expect('closed', 'dst'),
        expect('closed', 'dst'),
      ),
      point('首次常规开盘', '11-02T14:30', regular, expect('pre', 'dst')),
    ],
  },
  {
    group: zones,
    name: '长节名和重开时间能否读全',
    points: [
      point('长节名休市', '01-19T17:00', holidayClosed),
      point('假期当晚夜盘', '01-20T01:00', holidayNight, holidayClosed),
    ],
  },
  {
    group: notices,
    name: '假期和独立维护公告是否同时显示',
    variant: 'independent',
    points: [
      point('感恩节中午', '11-26T17:00', expect('closed', 'holiday', 'other')),
    ],
  },
  {
    group: notices,
    name: '无节名时如何展示假期通知',
    variant: 'anonymousHoliday',
    points: [
      point('仅有事件日期', '11-25T17:00', expect('regular', 'holiday')),
      point('假期休市', '11-26T17:00', holidayClosed),
    ],
  },
  {
    group: notices,
    name: '缺少重开时间如何展示',
    variant: 'noReopen',
    points: [point('没有常规重开时间', '11-26T17:00', holidayClosed)],
  },
  {
    group: notices,
    name: '无名临时事件如何展示',
    variant: 'unnamed',
    points: [point('没有事件名或重开时间', '11-18T15:10', maintenance)],
  },
  ...(
    [
      ['marketFirst', '新 market 能否清空旧周历通知'],
      ['sessionsFirst', '旧 market 迟到会不会带回通知'],
      ['sameSecond', '同秒响应以哪份通知为准'],
    ] as const
  ).map(([feed, name]) => ({
    group: responses,
    name,
    points: [
      point('截止前两份响应都有通知', '11-30T08:59:59', earlyNight),
      point('盘前收到响应', '11-30T09:00', pre, undefined, feed),
    ],
  })),
  ...(
    [
      ['short', '历史短周历如何恢复'],
      ['unordered', '区段乱序如何恢复'],
      ['overlap', '区段重叠如何恢复'],
      ['error', '首次请求失败如何重试'],
    ] as const
  ).map(([variant, name]) => ({
    group: responses,
    name,
    variant,
    zone: 'Asia/Shanghai' as const,
    points: [point('首次响应', sundaySessions.server_time, earlyNight)],
    hint:
      variant === 'error'
        ? '首次进入显示重试，点弹窗内的重试恢复周历。'
        : '初始显示 Trading hours pending，点弹窗内的重试恢复完整周历。',
  })),
];

export function sourceFor(scenario: Scenario, step: Point, recovered: boolean) {
  if (step.feed === 'thursday') {
    return '生产实抓 · 12/03 api.rabby.io/v1/stock/market 和 sessions';
  }
  if (step.feed === 'sunday' || (scenario.variant === 'short' && !recovered)) {
    return '历史实抓 · 11/29 api.rabby.io/v1/stock/sessions（9 天范围）；入口取其 current';
  }
  if (step.feed === 'sameSecond') {
    return '冲突样本 · 同秒 market 保留旧通知，sessions 已清空';
  }
  return '规则重建 · 1202 合同和更新后的通知截止规则；感恩节区段与事件字段来自 11/29 实抓';
}

import type { Variant } from './calendar.regression';
import { exchange, type Zone } from './time.regression';

type Point = {
  label: string;
  time: number;
  expected: string;
  before?: string;
};
export type Scenario = {
  name: string;
  source: string;
  zone: Zone;
  variant: Variant;
  points: Point[];
  abnormal?: boolean;
};
const captured = '感恩节周历原始响应 · 区段和特殊日实测，通知窗口按合同回放';
const constructed = '按 1202 接口与交易日历构造';
const shortSource = '11/29 原始周历的范围终点，按 1202 合同构造重试响应';
function p(
  label: string,
  utc: string,
  expected: string,
  before?: string,
): Point {
  return {
    label,
    time: Date.parse('2026-' + utc + 'Z') / 1000,
    expected,
    before,
  };
}
function scenario(
  name: string,
  points: Point[],
  zone: Zone = exchange,
  source = constructed,
  variant: Variant = 'calendar',
): Scenario {
  return { name, points, zone, source, variant };
}
const holiday =
  '顶部 Thanksgiving；同一假期通知去重。上海重开 Fri 22:30 · UTC+8。';
const early =
  '上海 Today · Early close 02:00；纽约 Today · Early close 13:00。';
export const catalogue: Scenario[] = [
  scenario(
    '感恩节次日 · 上海周五 23:00',
    [
      p(
        '周五 23:00',
        '11-27T15:00',
        '上海 Regular，尚余 3h；Sat 28 Nov · Early close 02:00, reopens Mon 22:30。纽约为 Today 13:00。',
      ),
      p(
        '上海午夜',
        '11-27T16:00',
        early,
        '上海仍为 Fri 23:59，通知日期 Sat 28 Nov。',
      ),
      p(
        '提前收盘',
        '11-27T18:00',
        '入口和弹窗转 Post-Mkt；上海 02:00 至 06:00。',
        'Regular，剩 1m。',
      ),
      p(
        '盘后结束',
        '11-27T22:00',
        'Closed；美东仍是周五，通知继续显示。',
        'Post-Mkt，剩 1m。',
      ),
      p(
        '美东午夜',
        '11-28T05:00',
        'Closed；服务端保留提前收盘通知，UI 已过滤。',
        '上海 Today；美东仍是事件日。',
      ),
      p(
        '周日实测',
        '11-30T01:59:02',
        'Overnight；响应仍有上一周五的 early_close，弹窗无通知。',
      ),
    ],
    'Asia/Shanghai',
    captured,
  ),
  scenario('普通日 · 四个时段与倒计时', [
    p(
      '夜盘转盘前',
      '11-17T09:00',
      'Pre-Mkt，距开盘 5h 30m。',
      'Overnight，距常规开盘 5h 31m。',
    ),
    p('距开盘 90 分钟', '11-17T13:00', 'Market opens in 1h 30m。'),
    p(
      '整一小时',
      '11-17T13:30',
      'Market opens in 1h 0m。',
      'Market opens in 1h 1m。',
    ),
    p(
      '不足一小时',
      '11-17T13:31',
      'Market opens in 59m。',
      'Market opens in 1h 0m。',
    ),
    p(
      '常规开盘',
      '11-17T14:30',
      'Regular，距收盘 6h 30m；无通知。',
      'Pre-Mkt，Market opens in 1m。',
    ),
    p(
      '常规收盘',
      '11-17T21:00',
      'Post-Mkt，距盘后结束 4h。',
      'Regular，Market closes in 1m。',
    ),
    p(
      '夜盘开始',
      '11-18T01:00',
      'Overnight，距次日常规开盘 13h 30m。',
      'Post-Mkt，After-hours ends in 1m。',
    ),
  ]),
  scenario(
    '普通周末 · 周五收盘与周日恢复',
    [
      p('周五收盘', '11-20T21:00', 'Post-Mkt。', 'Regular，剩 1m。'),
      p(
        '周五盘后结束',
        '11-21T01:00',
        'Closed；无假期摘要、无通知，保留浮标。',
        'Post-Mkt，剩 1m。',
      ),
      p(
        '上海换周',
        '11-22T16:00',
        '上海周一高亮，纽约仍为周日；两地均 Closed。',
        '上海和纽约均为周日，展示上一周。',
      ),
      p(
        '周日夜盘恢复',
        '11-23T01:00',
        'Overnight；纽约周日，上海周一。',
        '周末 Closed。',
      ),
      p('周一常规开盘', '11-23T14:30', 'Regular。', 'Pre-Mkt，距开盘 1m。'),
    ],
    'Asia/Shanghai',
  ),
  scenario(
    '感恩节 · 提醒、休市与重开',
    [
      p(
        '提前 24 小时',
        '11-25T05:00',
        '出现 Thu 26 Nov · Thanksgiving，日期不随观察时区移动。',
        '无假期通知。',
      ),
      p('进入假期', '11-26T01:00', holiday, 'Post-Mkt，假期提醒仍在。'),
      p('假期中午', '11-26T17:00', holiday),
      p(
        '恢复夜盘',
        '11-27T01:00',
        'Overnight；假期通知恢复显示，常规开盘仍在上海周五 22:30。',
        holiday,
      ),
      p(
        '两条通知',
        '11-27T05:00',
        'Overnight；先 Early close，后 Thanksgiving。',
        '仅 Thanksgiving。',
      ),
      p(
        '进入盘前',
        '11-27T09:00',
        'Pre-Mkt，两条通知继续显示。',
        'Overnight，两条通知。',
      ),
      p(
        '常规开盘',
        '11-27T14:30',
        'Regular；假期通知退出，提前收盘通知保留。',
        'Pre-Mkt，两条通知。',
      ),
    ],
    'Asia/Shanghai',
    captured,
  ),
  scenario('长假期名 · Martin Luther King, Jr. Day', [
    p(
      '假期中午',
      '01-19T17:00',
      'Market closed 与节名同行，宽度不足时整句换到下一行。',
    ),
    p(
      '当晚夜盘',
      '01-20T01:00',
      'Overnight，显示假期提醒。',
      'Holiday，显示 Market closed。',
    ),
  ]),
  scenario(
    'Good Friday · 假期接周末',
    [
      p(
        '悉尼观察重开偏移',
        '04-03T16:00',
        '悉尼观察时 UTC+11，Market opens Mon 23:30 · UTC+10。',
      ),
      p('周六休市', '04-04T12:00', 'Closed，周历连续休市，假期提醒保留。'),
      p(
        '周日夜盘',
        '04-06T00:00',
        'Overnight，恢复可交易，尚未常规开盘。',
        'Closed。',
      ),
      p(
        '周一常规开盘',
        '04-06T13:30',
        'Regular，假期通知退出。',
        'Pre-Mkt，假期通知仍在。',
      ),
    ],
    'Australia/Sydney',
  ),
  scenario(
    '盘中熔断 · 暂停与恢复',
    [
      p('触发前', '11-17T15:14', 'Regular，无熔断通知。'),
      p(
        '触发熔断',
        '11-17T15:15',
        'Closed，有熔断通知；周历 10:15 至 10:30 ET 为缺口。',
        'Regular，无熔断通知。',
      ),
      p(
        '当天恢复',
        '11-17T15:30',
        'Regular，盘中两段；通知重开字段是周三 09:30 ET。',
        'Closed，距恢复 1 秒。',
      ),
      p(
        '美东次日',
        '11-18T05:00',
        'Overnight；旧熔断通知已过滤。',
        '仍是美东事件日，熔断通知可见。',
      ),
    ],
    exchange,
    constructed,
    'halt',
  ),
  scenario(
    '自定义事件 · 临时休市',
    [
      p(
        '暂停',
        '11-18T16:00',
        'Closed，出现 Exchange maintenance；重开字段为周四 09:30 ET。',
        'Regular，无公告。',
      ),
      p(
        '恢复',
        '11-18T16:20',
        'Regular，恢复后的盘中色带与维护缺口相邻。',
        'Closed。',
      ),
    ],
    exchange,
    constructed,
    'custom',
  ),
  scenario(
    '其他事件 · 无名、无重开时间',
    [
      p(
        '维护中',
        '11-18T16:10',
        'Closed，Today · Market update，无 reopens 分句。',
      ),
    ],
    exchange,
    constructed,
    'unnamed',
  ),
  scenario(
    '感恩节 · 保留独立维护公告',
    [
      p(
        '两种事件',
        '11-26T17:00',
        '顶部去重 Thanksgiving，仅保留次日计划维护公告 Exchange maintenance。',
      ),
    ],
    exchange,
    captured + '；独立维护按合同构造',
    'independent',
  ),
  scenario(
    '感恩节 · 缺名称按重开时间去重',
    [
      p(
        '仅日期预告',
        '11-25T17:00',
        'Thu 26 Nov · Holiday，保留美东事件日期。',
      ),
      p(
        '休市去重',
        '11-26T17:00',
        '顶部 Holiday，重开时刻相同，重复通知隐藏。',
      ),
    ],
    exchange,
    captured + '；名称置 null',
    'anonymousHoliday',
  ),
  scenario('美国夏令时开始 · 23 小时日', [
    p(
      '提前 48 小时',
      '03-06T07:00',
      '出现 U.S. DST starts · opens 1h earlier。',
      '无 DST 通知。',
    ),
    p(
      '春季跳时',
      '03-08T07:00',
      '纽约 03:00 EDT；周日 23 小时，浮标跳过 02 点。',
      '纽约 01:59:59 EST。',
    ),
    p(
      '首次常规开盘',
      '03-09T13:30',
      'Regular，DST 通知退出；纽约 09:30、上海 21:30、加德满都 19:15。',
      'Pre-Mkt，仍有 DST 通知。',
    ),
  ]),
  scenario('美国夏令时结束 · 25 小时日', [
    p(
      '提前 48 小时',
      '10-30T06:00',
      '出现 U.S. DST ends · opens 1h later。',
      '无 DST 通知。',
    ),
    p('第一次 01:00', '11-01T05:00', '纽约 01:00 EDT，UTC−4。'),
    p(
      '秋季回拨',
      '11-01T06:00',
      '纽约第二次 01:00，UTC−5；周日 25 小时，浮标向前推进一小时。',
      '纽约 01:59:59 EDT。',
    ),
    p(
      '首次常规开盘',
      '11-02T14:30',
      'Regular，DST 通知退出；纽约 09:30、上海 22:30、加德满都 20:15。',
      'Pre-Mkt，仍有 DST 通知。',
    ),
  ]),
  scenario(
    '假期 · 缺常规重开时刻',
    [
      p(
        '假期中午',
        '11-26T17:00',
        '顶部仍显示 Market closed，省略 Market opens。',
      ),
    ],
    exchange,
    captured + '；可空重开字段置 null',
    'noReopen',
  ),
  ...(
    [
      ['short', '历史短周历', shortSource],
      ['unordered', '区段乱序', constructed],
      ['overlap', '区段重叠', constructed],
      ['error', '首次加载失败', constructed],
    ] as const
  ).map(([variant, name, source]) => ({
    ...scenario(
      name,
      [
        p(
          '故障观察点',
          '11-30T04:32',
          variant === 'error'
            ? '弹窗显示重试；点击后展示完整周历。'
            : 'Trading hours pending；点击重试后显示完整的本地周一至周日。',
        ),
      ],
      'Asia/Shanghai',
      source,
      variant,
    ),
    abnormal: true,
  })),
];

import { CUSTOM_HISTORY_ACTION } from '@/types/history';
import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';

// Lending 交易共用的 ga：交易历史按 customAction 归类，预执行按 preExecScope 只回放
// Lending 自己的 pending 交易。prefetch 也必须带上，签名器会按交易指纹复用 prefetch
// 的预执行结果，openDirect 时不会重新预执行。
export const LENDING_TX_GA = {
  customAction: CUSTOM_HISTORY_ACTION.LENDING,
  preExecScope: PRE_EXEC_SCOPE.Lending,
} as const;

// 个人剩余借款安全边际系数
export const BORROW_SAFE_MARGIN = 0.99;

// 池子剩余存/借款额度安全边际系数
export const SUPPLY_UI_SAFE_MARGIN = 0.995;

// 池子黄色警告阈值
export const RESERVE_USAGE_WARNING_THRESHOLD = 0.98;
// 池子红色警告阈值
export const RESERVE_USAGE_BLOCK_THRESHOLD = 0.9999;

// 借款/质押等操作后的健康因子低于该值时，显示风险确认复选框
export const HF_RISK_CHECKBOX_THRESHOLD = 1.5; // 1.5

// 顶部/通用健康因子颜色阈值：>=3 绿色，<1.1 红色，其余为黄色
export const HF_COLOR_GOOD_THRESHOLD = 3; // 3.0
export const HF_COLOR_BAD_THRESHOLD = 1.1; // 1.1

// emode操作预估时，健康因子低于该值时，阻断用户操作
export const HF_BLOCK_THRESHOLD = 1.01;

export const USD_DECIMALS = 8;

// 模拟原生代币的地址
export const API_ETH_MOCK_ADDRESS =
  '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';

export const referralCode = '1608';

// withdraw：最大可提取金额的健康因子阈值
export const MAX_CLICK_WITHDRAW_HF_THRESHOLD = 1.05;

// max时为了偿还利息额外给的阈值
export const REPAY_AMOUNT_MULTIPLIER = 1.0025;

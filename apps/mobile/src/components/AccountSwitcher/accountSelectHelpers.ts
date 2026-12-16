import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import { getAliasName } from '@/core/apis/contact';
import { ellipsisAddress } from '@/utils/address';

type AccountDisplayInput = {
  address: string;
  aliasName?: string;
};

export type ResolvedAccountPillLabel = {
  label: string;
  /** true 表示未设置自定义备注（命中默认地址/缩略地址），应交由原生 ellipsizeMode="middle" 省略，避免出现两段 "..." */
  isAddressFallback: boolean;
};

/** 解析顶部胶囊展示名称：优先自定义备注；命中默认缩略地址或原地址时返回完整地址并标记中段省略 */
export function resolveAccountPillLabel(
  account?: AccountDisplayInput | null,
): ResolvedAccountPillLabel {
  if (!account?.address) {
    return { label: '', isAddressFallback: false };
  }
  const shortAddr = ellipsisAddress(account.address);
  const alias =
    account.aliasName?.trim() || getAliasName(account.address)?.trim() || '';
  if (
    !alias ||
    alias.toLowerCase() === shortAddr.toLowerCase() ||
    isSameAddress(alias, account.address)
  ) {
    return {
      label: account.address,
      isAddressFallback: true,
    };
  }
  return {
    label: alias,
    isAddressFallback: false,
  };
}

/** 按内容列宽比例计算头部地址胶囊最大宽度（适配 360dp 安卓与 Duo 382pt 外屏） */
export function computeResponsivePillMaxWidth({
  windowWidth,
  horizontalPadding,
  ratio,
  minWidth,
  maxWidth,
}: {
  windowWidth: number;
  horizontalPadding: number;
  ratio: number;
  minWidth: number;
  maxWidth: number;
}): number {
  return Math.min(
    maxWidth,
    Math.max(
      minWidth,
      Math.floor((windowWidth - horizontalPadding * 2) * ratio),
    ),
  );
}

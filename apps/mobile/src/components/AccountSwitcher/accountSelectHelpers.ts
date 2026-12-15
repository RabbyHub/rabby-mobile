import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import { getAliasName } from '@/core/apis/contact';
import { ellipsisAddress } from '@/utils/address';

type AccountDisplayInput = {
  address: string;
  aliasName?: string;
};

/** 解析账户展示名称：去空白、回退联系人别名，并将全地址别名折叠为缩略地址 */
export function resolveAccountDisplayName(
  account?: AccountDisplayInput | null,
): string {
  if (!account?.address) {
    return '';
  }
  const shortAddr = ellipsisAddress(account.address);
  const alias =
    account.aliasName?.trim() ||
    getAliasName(account.address)?.trim() ||
    shortAddr;
  if (
    alias.toLowerCase() === shortAddr.toLowerCase() ||
    isSameAddress(alias, account.address)
  ) {
    return shortAddr;
  }
  return alias;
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

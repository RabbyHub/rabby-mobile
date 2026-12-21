type AccountIdentity = {
  address: string;
  brandName: string;
  type: string;
};

type AccountIdentityKeyInput = {
  address?: string | null;
  brandName?: string | null;
  type: string;
};

export function getAccountIdentityKey(
  account?: AccountIdentityKeyInput | null,
) {
  if (!account) {
    return '';
  }
  const normalizedAddress = account.address?.trim().toLowerCase();
  if (!normalizedAddress) {
    return '';
  }
  return `${account.type}:${account.brandName ?? ''}:${normalizedAddress}`;
}

export function isSameAccount(
  account?: AccountIdentity | null,
  target?: AccountIdentity | null,
) {
  if (!account || !target) {
    return false;
  }

  return (
    target.address.toLowerCase() === account.address.toLowerCase() &&
    target.brandName === account.brandName &&
    target.type === account.type
  );
}

import { act, renderHook } from '@testing-library/react-native';
import { openapi } from '@/core/request';
import type { Account } from '@/types/account';
import {
  createSendRiskStore,
  getApprovedSend,
  resolveSendAddressDesc,
  useSendTokenRisks,
} from './useSendTokenRisks';

jest.mock('@/core/request', () => ({
  openapi: {
    checkSpoofing: jest.fn(),
    hasTransferAllChain: jest.fn(),
    checkTokenDepositForbidden: jest.fn(),
  },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const from = '0x' + 'a1'.repeat(20);
const to = '0x' + 'b2'.repeat(20);
const other = '0x' + 'c3'.repeat(20);
const scam = 'page.confirmAddress.risks.scamAddress';
const firstTransfer = 'page.confirmAddress.risks.noSend';
const checkSpoofing = openapi.checkSpoofing as jest.Mock;
const checkTransfer = openapi.hasTransferAllChain as jest.Mock;
const checkDeposit = openapi.checkTokenDepositForbidden as jest.Mock;
type Props = Parameters<typeof useSendTokenRisks>[0];
function setup(overrides: Partial<Props> = {}) {
  const props: Props = {
    account: {
      address: from,
      type: 'Simple Key Pair',
      brandName: 'private',
    } as Account,
    token: { chain: 'eth', id: 'eth' },
    to,
    active: true,
    hasPositiveTips: false,
    addressDesc: { is_scam: false } as Props['addressDesc'],
    store: createSendRiskStore(),
    ...overrides,
  };
  const view = renderHook(useSendTokenRisks, { initialProps: props });
  return {
    ...view,
    props,
    approved: () => getApprovedSend(props.store, props),
  };
}

function defer(mock: jest.Mock) {
  let finish!: (value: unknown) => void;
  mock.mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  return (value: unknown) => act(async () => finish(value));
}
const settle = () => act(async () => undefined);

beforeEach(() => {
  jest.resetAllMocks();
  checkSpoofing.mockResolvedValue({ is_spoofing: false });
  checkTransfer.mockResolvedValue({ has_transfer: true });
  checkDeposit.mockResolvedValue({});
});

it('blocks a previously used recipient until a negative verdict arrives', async () => {
  const finish = defer(checkSpoofing);
  const { result, approved } = setup({ hasPositiveTips: true });
  await settle();
  expect(checkSpoofing).toHaveBeenCalledWith({ from, to });
  expect(result.current.canSubmit).toBe(false);
  expect(approved()).toBeNull();
  await finish({ is_spoofing: false });
  expect(result.current.canSubmit).toBe(true);
  expect(approved()).toMatchObject({ forceSignTx: false, warning: null });
});

it('does not transfer a first-send checkmark to a late scam warning', async () => {
  const finish = defer(checkSpoofing);
  checkTransfer.mockResolvedValue({ has_transfer: false });
  const { result, approved } = setup();
  await settle();
  expect(result.current.warning?.value).toBe(firstTransfer);
  act(() => result.current.setChecked(true));
  expect(result.current.canSubmit).toBe(false);
  await finish({ is_spoofing: true });
  expect(result.current.warning?.value).toBe(scam);
  expect(result.current.checked).toBe(false);
  expect(approved()).toBeNull();
  act(() => result.current.setChecked(true));
  expect(approved()?.warning?.value).toBe(scam);
  act(() => result.current.setChecked(false));
  expect(approved()).toBeNull();
});

it('requires new consent for each transfer, even with positive tips or identical warnings', async () => {
  checkSpoofing.mockResolvedValue({ is_spoofing: true });
  checkTransfer.mockResolvedValue({ has_transfer: false });
  const { props, result, rerender } = setup({
    hasPositiveTips: true,
    tokenRisk: 'token',
  });
  await settle();
  let current = props;
  for (const change of [
    { token: { chain: 'bsc', id: 'eth' } },
    { token: { chain: 'bsc', id: 'other' } },
    { account: { ...props.account!, type: 'Ledger Hardware' } },
    { account: { ...props.account!, address: other } },
    { to: from },
    { to },
  ]) {
    expect(result.current.warning?.value).toBe(scam);
    act(() => result.current.setChecked(true));
    expect(result.current.canSubmit).toBe(true);
    expect(getApprovedSend(props.store, current)).not.toBeNull();
    current = { ...current, ...change };
    expect(getApprovedSend(props.store, current)).toBeNull();
    rerender(current);
    expect(result.current.canSubmit).toBe(false);
    await settle();
    expect(result.current.checked).toBe(false);
  }
  expect(checkSpoofing).toHaveBeenCalledTimes(4);
});

it.each(['sender', 'recipient'])(
  'ignores an obsolete response after changing the %s',
  async field => {
    const old = defer(checkSpoofing);
    const next = defer(checkSpoofing);
    const { props, result, rerender } = setup();
    rerender(
      field === 'sender'
        ? { ...props, account: { ...props.account!, address: other } }
        : { ...props, to: other },
    );
    await next({ is_spoofing: true });
    await old({ is_spoofing: false });
    expect(result.current.warning?.value).toBe(scam);
    expect(result.current.canSubmit).toBe(false);
  },
);

it('keeps the current transfer and deposit results when an earlier recipient resolves last', async () => {
  const oldTransfer = defer(checkTransfer);
  const oldDeposit = defer(checkDeposit);
  checkTransfer.mockResolvedValue({ has_transfer: false });
  const { props, result, rerender } = setup();
  rerender({ ...props, to: other });
  await settle();
  await oldTransfer({ has_transfer: true });
  await oldDeposit({ msg: 'old deposit warning' });
  expect(result.current.warning?.value).toBe(firstTransfer);
});

it('never carries a previous token deposit warning or checkmark to a new token', async () => {
  checkDeposit.mockResolvedValueOnce({ msg: 'deposit' });
  checkSpoofing.mockResolvedValue({ is_spoofing: true });
  const { props, result, rerender } = setup();
  await settle();
  expect(result.current.warning?.value).toBe('deposit');
  act(() => result.current.setChecked(true));
  rerender({ ...props, token: { chain: 'eth', id: 'other' } });
  expect(result.current.warning?.value).toBe(scam);
  expect(result.current.checked).toBe(false);
  await settle();
  expect(checkSpoofing).toHaveBeenCalledTimes(1);
});

it('keeps the token warning and waits for the current address description', async () => {
  const { props, result, rerender, approved } = setup({
    tokenRisk: 'token',
    addressDesc: undefined,
  });
  await settle();
  expect(result.current.warning?.value).toBe('token');
  act(() => result.current.setChecked(true));
  expect(approved()).toBeNull();
  rerender({ ...props, addressDesc: null });
  expect(approved()?.warning?.value).toBe('token');
  rerender({
    ...props,
    addressDesc: { is_scam: true } as Props['addressDesc'],
  });
  expect(result.current.warning?.value).toBe(scam);
  expect(approved()).toBeNull();
});

it.each(['completed', 'pending'])(
  'requires full signing when the description stalls with a %s spoofing check',
  async status => {
    jest.useFakeTimers();
    try {
      if (status === 'pending') {
        defer(checkSpoofing);
      }
      const { props, approved, result, rerender } = setup({
        addressDesc: undefined,
      });
      const lookup = jest.fn();
      const finish = defer(lookup);
      const publish = jest.fn(addressDesc =>
        rerender({ ...props, addressDesc }),
      );
      const request = resolveSendAddressDesc(lookup()).then(publish);
      await settle();
      act(() => jest.advanceTimersByTime(2999));
      expect(approved()).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(1);
        await request;
      });
      expect(result.current.canSubmit).toBe(true);
      expect(approved()).toMatchObject({ forceSignTx: true, warning: null });
      await finish({ is_scam: false });
      expect(publish).toHaveBeenCalledTimes(1);
      expect(approved()?.forceSignTx).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  },
);

it('requires full signing when the description lookup fails', async () => {
  const addressDesc = await resolveSendAddressDesc(Promise.resolve(undefined));
  const { approved } = setup({ addressDesc });
  await settle();
  expect(approved()?.forceSignTx).toBe(true);
});

it.each([
  null,
  {},
  { is_spoofing: 'false' },
  { is_spoofing: 0 },
  new Error('offline'),
])('requires full signing on an unavailable verdict (%p)', async response => {
  if (response instanceof Error) {
    checkSpoofing.mockRejectedValue(response);
  } else {
    checkSpoofing.mockResolvedValue(response);
  }
  const { approved, result } = setup();
  await settle();
  expect(result.current.canSubmit).toBe(true);
  expect(approved()).toMatchObject({ forceSignTx: true, warning: null });
});

it('uses full signing at three seconds and ignores late results', async () => {
  jest.useFakeTimers();
  try {
    const finish = defer(checkSpoofing);
    const { approved, result, unmount } = setup();
    await settle();
    act(() => jest.advanceTimersByTime(2999));
    expect(approved()).toBeNull();
    act(() => jest.advanceTimersByTime(1));
    expect(approved()?.forceSignTx).toBe(true);
    await finish({ is_spoofing: true });
    expect(result.current.warning).toBeNull();
    expect(approved()?.forceSignTx).toBe(true);
    unmount();
    expect(approved()).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

it('skips self-transfers, incomplete addresses and inactive screens', async () => {
  const { props, result, rerender } = setup({ to: from.replace(/a/g, 'A') });
  await settle();
  expect(result.current.canSubmit).toBe(true);
  rerender({ ...props, to: 'invalid' });
  expect(result.current.canSubmit).toBe(false);
  rerender({ ...props, to, account: null });
  rerender({ ...props, to, active: false });
  expect(checkSpoofing).not.toHaveBeenCalled();
  expect(checkTransfer).not.toHaveBeenCalled();
  expect(result.current.canSubmit).toBe(false);
});

it('rechecks after a send and invalidates the old approval immediately', async () => {
  checkSpoofing.mockResolvedValue({ is_spoofing: true });
  const { result, approved } = setup();
  await settle();
  act(() => result.current.setChecked(true));
  expect(approved()).not.toBeNull();
  act(() => result.current.refresh());
  expect(approved()).toBeNull();
  await settle();
  expect(checkSpoofing).toHaveBeenCalledTimes(2);
  expect(result.current.checked).toBe(false);
});

import {
  createPerpsFundingLedgerQuery,
  fetchLatestPerpsFundingLedger,
  fetchPendingPerpsFundingLedger,
  PERPS_FUNDING_LEDGER_PAGE_LIMIT,
} from './fundingHistoryLedgerQuery';

type Scope = Readonly<{ account: string; generation: number }>;

const getScopeKey = (scope: Scope) =>
  `${scope.account.toLowerCase()}::${scope.generation}`;

describe('funding history ledger query', () => {
  it('shares one request inside an account generation', async () => {
    let resolveRequest: ((items: readonly string[]) => void) | undefined;
    const fetchLedger = jest.fn(
      () =>
        new Promise<readonly string[]>(resolve => {
          resolveRequest = resolve;
        }),
    );
    const applyLedger = jest.fn();
    const scope = { account: '0xabc', generation: 1 };
    const query = createPerpsFundingLedgerQuery({
      applyLedger,
      fetchLedger,
      getScope: () => scope,
      getScopeKey,
    });

    const first = query();
    const second = query();
    expect(first).toBe(second);
    expect(fetchLedger).toHaveBeenCalledTimes(1);

    resolveRequest?.(['ledger']);
    await expect(first).resolves.toBe(true);
    expect(applyLedger).toHaveBeenCalledWith(['ledger'], scope);
  });

  it('drops an A to B to A response from the old generation', async () => {
    let scope: Scope = { account: '0xabc', generation: 1 };
    let resolveRequest: ((items: readonly string[]) => void) | undefined;
    const applyLedger = jest.fn();
    const query = createPerpsFundingLedgerQuery({
      applyLedger,
      fetchLedger: () =>
        new Promise<readonly string[]>(resolve => {
          resolveRequest = resolve;
        }),
      getScope: () => scope,
      getScopeKey,
    });

    const request = query();
    scope = { account: '0xdef', generation: 2 };
    scope = { account: '0xabc', generation: 3 };
    resolveRequest?.(['stale-ledger']);

    await expect(request).resolves.toBe(false);
    expect(applyLedger).not.toHaveBeenCalled();
  });

  it('allows a retry after a failed request', async () => {
    const onError = jest.fn();
    const fetchLedger = jest
      .fn<Promise<readonly string[]>, [Scope]>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(['ledger']);
    const applyLedger = jest.fn();
    const scope = { account: '0xabc', generation: 1 };
    const query = createPerpsFundingLedgerQuery({
      applyLedger,
      fetchLedger,
      getScope: () => scope,
      getScopeKey,
      onError,
    });

    await expect(query()).resolves.toBe(false);
    await expect(query()).resolves.toBe(true);
    expect(fetchLedger).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(applyLedger).toHaveBeenCalledWith(['ledger'], scope);
  });

  it('narrows a full ledger response until the newest rows fit', async () => {
    const day = 24 * 60 * 60 * 1_000;
    const now = 100 * day;
    const full = Array.from(
      { length: PERPS_FUNDING_LEDGER_PAGE_LIMIT },
      (_, time) => ({ time }),
    );
    const latest = [{ time: now - 1 }];
    const fetchPage = jest.fn(async (startTime: number) =>
      startTime < now - 30 * day + 1 ? full : latest,
    );

    await expect(
      fetchLatestPerpsFundingLedger({ fetchPage, now }),
    ).resolves.toEqual({ items: latest, startTime: now - 15 * day });
    expect(fetchPage.mock.calls.map(([startTime]) => startTime)).toEqual([
      0,
      now - 30 * day,
      now - 15 * day,
    ]);
  });

  it('reaches newer pending settlements beyond a full page within three requests', async () => {
    const page = (from: number) =>
      Array.from({ length: PERPS_FUNDING_LEDGER_PAGE_LIMIT }, (_, i) => ({
        time: from + i,
      }));
    const fetchPage = jest.fn(async (startTime: number) => page(startTime));

    const segments = await fetchPendingPerpsFundingLedger({
      fetchPage,
      startTimes: [10_000, 0, 1_500, 0, 20_000],
    });

    // 1_500 lies inside the first page, so continue from its newest row;
    // no start follows the second page, so jump to 10_000; then stop at the cap.
    expect(fetchPage.mock.calls.map(([startTime]) => startTime)).toEqual([
      0, 1_999, 10_000,
    ]);
    expect(segments.map(segment => segment.startTime)).toEqual([
      0, 1_999, 10_000,
    ]);
  });
});
